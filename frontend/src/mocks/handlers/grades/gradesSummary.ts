import { http, HttpResponse } from 'msw'
import type { ClassroomGradeStudentSummaryDto } from '../../../api/types/grades'
import {
  computeProvisionalWeightedAverage,
  getProvisionalAppreciation,
  computeProvisionalSubjectAverage,
} from '../../../utils/gradeCalculations'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess, getTeacherAssignedClassroomIds } from '../../helpers'
import { bandsFor, getMockSchoolSettings } from '../../schoolSettings'
import { resolveCurrentSequenceForSchool, getEffectiveWorkflowStatus } from './helpers'

export const gradesSummaryHandlers = [
  http.get('/api/classrooms/:classroomId/grades-summary/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'L')
    if ('error' in auth) return auth.error

    const classroom = mockDb.classrooms.find(
      (c) => c.id === params.classroomId && c.school === auth.schoolId,
    )
    if (!classroom) {
      return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'TEACHER') {
      const assignedIds = getTeacherAssignedClassroomIds(auth.user, auth.schoolId)
      if (!assignedIds.includes(classroom.id)) {
        return HttpResponse.json({ detail: 'Accès refusé à cette classe.' }, { status: 403 })
      }
    }

    const url = new URL(request.url)
    const seqParam = url.searchParams.get('sequence')
    const classSequences = mockDb.sequences
      .filter((s) => s.school === auth.schoolId && s.academic_year === classroom.academic_year)
      .sort((a, b) => a.number - b.number)

    const targetSeq = seqParam
      ? (classSequences.find((s) => s.id === seqParam) ?? null)
      : (resolveCurrentSequenceForSchool(auth.schoolId) ?? classSequences[0] ?? null)

    const classSubjects = mockDb.subjects.filter(
      (s) => s.school === auth.schoolId && s.classroom === classroom.id,
    )
    const subjectIds = new Set(classSubjects.map((s) => s.id))
    const subjectCoeff = new Map(classSubjects.map((s) => [s.id, s.coefficient]))

    const enrolledStudents = mockDb.enrollments
      .filter((e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year)
      .map((e) => mockDb.students.find((s) => s.id === e.student))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .sort((a, b) => {
        const ln = a.last_name.localeCompare(b.last_name, 'fr')
        return ln !== 0 ? ln : a.first_name.localeCompare(b.first_name, 'fr')
      })

    const rawRows = enrolledStudents.map((st) => {
      const stGrades = targetSeq
        ? mockDb.grades.filter(
            (g) =>
              g.school === auth.schoolId &&
              g.student === st.id &&
              g.sequence === targetSeq.id &&
              subjectIds.has(g.subject),
          )
        : []
      const avg = computeProvisionalWeightedAverage(
        stGrades.map((g) => ({ value: g.value, coefficient: subjectCoeff.get(g.subject) ?? 1 })),
      )
      return {
        student_id: st.id,
        matricule: st.matricule,
        first_name: st.first_name,
        last_name: st.last_name,
        average: avg,
        graded_subjects_count: stGrades.length,
        total_subjects_count: classSubjects.length,
      }
    })

    // Classement décroissant sur les élèves ayant au moins une note
    const rankedAverages = rawRows
      .filter((r) => r.average !== null)
      .slice()
      .sort((a, b) => (b.average ?? 0) - (a.average ?? 0))
    const rankByStudentId = new Map<string, number>()
    rankedAverages.forEach((row, idx) => {
      if (idx > 0 && row.average === rankedAverages[idx - 1]!.average) {
        rankByStudentId.set(
          row.student_id,
          rankByStudentId.get(rankedAverages[idx - 1]!.student_id)!,
        )
      } else {
        rankByStudentId.set(row.student_id, idx + 1)
      }
    })

    const students: ClassroomGradeStudentSummaryDto[] = rawRows.map((row) => ({
      ...row,
      rank: rankByStudentId.get(row.student_id) ?? null,
      appreciation: getProvisionalAppreciation(
        row.average,
        targetSeq
          ? bandsFor(auth.schoolId, classroom.id, targetSeq.id)
          : getMockSchoolSettings(auth.schoolId).appreciation_bands,
      ),
    }))

    const evolution = classSequences
      .map((seq) => {
        const studentAverages = enrolledStudents
          .map((st) => {
            const stGrades = mockDb.grades.filter(
              (g) =>
                g.school === auth.schoolId &&
                g.student === st.id &&
                g.sequence === seq.id &&
                subjectIds.has(g.subject),
            )
            return computeProvisionalWeightedAverage(
              stGrades.map((g) => ({
                value: g.value,
                coefficient: subjectCoeff.get(g.subject) ?? 1,
              })),
            )
          })
          .filter((a): a is number => a !== null)
        return {
          sequence_id: seq.id,
          sequence_number: seq.number,
          label: `Séq. ${seq.number}`,
          average: computeProvisionalSubjectAverage(studentAverages),
        }
      })
      .filter((pt) => pt.average !== null)

    return HttpResponse.json({
      classroom: classroom.id,
      sequence: targetSeq?.id ?? null,
      workflow_status: targetSeq
        ? getEffectiveWorkflowStatus(auth.schoolId, classroom.id, targetSeq.id)
        : 'OPEN',
      average_is_provisional: true,
      students,
      evolution,
    })
  }),
]
