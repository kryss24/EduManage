import { http, HttpResponse } from 'msw'
import type { GradeRecordDto } from '../../../api/types/grades'
import {
  getProvisionalPassStatus,
  computeProvisionalWeightedAverage,
} from '../../../utils/gradeCalculations'
import { applySimulation, mockDb } from '../../db'
import {
  requireFeatureAccess,
  validateOrdering,
  getTeacherAssignedClassroomIds,
  applySort,
  paginate,
} from '../../helpers'
import { getMockSchoolSettings } from '../../schoolSettings'

export const gradeRecordHandlers = [
  http.get('/api/grades/records/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['student__last_name', 'value', 'subject__name'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    const teacherClassroomIds =
      auth.user.role === 'TEACHER'
        ? new Set(getTeacherAssignedClassroomIds(auth.user, auth.schoolId))
        : null

    const { pass_threshold } = getMockSchoolSettings(auth.schoolId)
    let items: GradeRecordDto[] = mockDb.grades
      .filter((g) => g.school === auth.schoolId)
      .map((g) => {
        const student = mockDb.students.find((s) => s.id === g.student)
        const subject = mockDb.subjects.find((s) => s.id === g.subject)
        const classroom = subject
          ? mockDb.classrooms.find((c) => c.id === subject.classroom)
          : undefined
        const sequence = mockDb.sequences.find((s) => s.id === g.sequence)
        if (!student || !subject || !classroom || !sequence) return null
        if (teacherClassroomIds && !teacherClassroomIds.has(classroom.id)) return null
        return {
          id: g.id,
          student: student.id,
          student_matricule: student.matricule,
          student_name: `${student.last_name} ${student.first_name}`,
          classroom: classroom.id,
          classroom_name: classroom.name,
          subject: subject.id,
          subject_name: subject.name,
          coefficient: subject.coefficient,
          sequence: sequence.id,
          sequence_number: sequence.number,
          value: g.value,
          pass_status: getProvisionalPassStatus(g.value, pass_threshold) ?? 'FAIL',
          updated_at: g.updated_at,
        }
      })
      .filter((x): x is GradeRecordDto => x !== null)

    const classroomParam = url.searchParams.get('classroom')
    if (classroomParam) items = items.filter((r) => r.classroom === classroomParam)
    const subjectParam = url.searchParams.get('subject')
    if (subjectParam) items = items.filter((r) => r.subject === subjectParam)
    const sequenceParam = url.searchParams.get('sequence')
    if (sequenceParam) items = items.filter((r) => r.sequence === sequenceParam)
    const studentParam = url.searchParams.get('student')
    if (studentParam) items = items.filter((r) => r.student === studentParam)
    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter(
        (r) =>
          r.student_name.toLowerCase().includes(search) ||
          r.student_matricule.toLowerCase().includes(search) ||
          r.subject_name.toLowerCase().includes(search),
      )
    }

    items = applySort(items, orderingOrErr ?? 'student__last_name', {
      student__last_name: (r) => r.student_name.toLowerCase(),
      value: (r) => r.value,
      subject__name: (r) => r.subject_name.toLowerCase(),
    })

    const summaryAvg = computeProvisionalWeightedAverage(
      items.map((r) => ({ value: r.value, coefficient: r.coefficient })),
    )
    const passCount = items.filter((r) => r.value >= pass_threshold).length
    const failCount = items.length - passCount

    return HttpResponse.json({
      ...paginate(items, url),
      summary: {
        average: summaryAvg,
        average_is_provisional: true,
        pass_threshold,
        pass_count: passCount,
        fail_count: failCount,
      },
    })
  }),

  http.get('/api/students/:studentId/grades/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'L')
    if ('error' in auth) return auth.error

    const student = mockDb.students.find(
      (s) => s.id === params.studentId && s.school === auth.schoolId,
    )
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const url = new URL(request.url)
    const academicYearId =
      url.searchParams.get('academic_year') ??
      mockDb.years.find((y) => y.school === auth.schoolId && y.is_active)?.id ??
      null
    const sequenceFilter = url.searchParams.get('sequence')
    const subjectFilter = url.searchParams.get('subject')

    const academicYear = academicYearId
      ? (mockDb.years.find((y) => y.id === academicYearId && y.school === auth.schoolId) ?? null)
      : null

    const yearSequences = academicYear
      ? mockDb.sequences
          .filter((s) => s.school === auth.schoolId && s.academic_year === academicYear.id)
          .sort((a, b) => a.number - b.number)
      : []
    const yearSeqIdSet = new Set(yearSequences.map((s) => s.id))

    const allYearGrades = mockDb.grades
      .filter((g) => g.school === auth.schoolId && g.student === student.id)
      .filter((g) => (academicYear ? yearSeqIdSet.has(g.sequence) : true))
      .map((g) => {
        const subject = mockDb.subjects.find((s) => s.id === g.subject)
        const sequence = mockDb.sequences.find((s) => s.id === g.sequence)
        if (!subject || !sequence) return null
        return {
          id: g.id,
          subject: subject.id,
          subject_name: subject.name,
          coefficient: subject.coefficient,
          sequence: sequence.id,
          sequence_number: sequence.number,
          value: g.value,
          updated_at: g.updated_at,
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    const filteredGrades = allYearGrades
      .filter((item) => (!sequenceFilter ? true : item.sequence === sequenceFilter))
      .filter((item) => (!subjectFilter ? true : item.subject === subjectFilter))
      .sort((a, b) =>
        a.sequence_number !== b.sequence_number
          ? a.sequence_number - b.sequence_number
          : a.subject_name.localeCompare(b.subject_name, 'fr'),
      )

    const average = computeProvisionalWeightedAverage(
      filteredGrades.map((g) => ({ value: g.value, coefficient: g.coefficient })),
    )

    const evolution = yearSequences
      .map((seq) => {
        const seqGrades = allYearGrades
          .filter((g) => g.sequence === seq.id)
          .filter((g) => (!subjectFilter ? true : g.subject === subjectFilter))
        const avg = computeProvisionalWeightedAverage(
          seqGrades.map((g) => ({ value: g.value, coefficient: g.coefficient })),
        )
        return {
          sequence_id: seq.id,
          sequence_number: seq.number,
          label: `Séq. ${seq.number}`,
          average: avg,
        }
      })
      .filter((pt) => pt.average !== null)

    return HttpResponse.json({
      student: student.id,
      academic_year: academicYear?.id ?? null,
      academic_year_label: academicYear?.label ?? null,
      average,
      average_is_provisional: true,
      pass_threshold: getMockSchoolSettings(auth.schoolId).pass_threshold,
      pass_status: getProvisionalPassStatus(
        average,
        getMockSchoolSettings(auth.schoolId).pass_threshold,
      ),
      grades: filteredGrades,
      evolution,
    })
  }),
]
