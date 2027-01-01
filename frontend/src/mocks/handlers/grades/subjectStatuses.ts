import { http, HttpResponse } from 'msw'
import type { SubjectGradeStatusDto } from '../../../api/types/grades'
import {
  classifyEntryStatus,
  computeProvisionalSubjectAverage,
} from '../../../utils/gradeCalculations'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import {
  resolveCurrentSequenceForSchool,
  getTeacherRecordIdsForUser,
  getEffectiveWorkflowStatus,
  canUserEditSubject,
} from './helpers'

export const subjectStatusHandlers = [
  http.get('/api/grades/subject-statuses/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const classroomId = url.searchParams.get('classroom')
    const sequenceId = url.searchParams.get('sequence')

    const sequence = sequenceId
      ? (mockDb.sequences.find((s) => s.id === sequenceId && s.school === auth.schoolId) ?? null)
      : resolveCurrentSequenceForSchool(auth.schoolId)

    if (sequenceId && !sequence) {
      return HttpResponse.json({ detail: 'Séquence introuvable.' }, { status: 404 })
    }

    const yearId =
      mockDb.classrooms.find((c) => c.id === classroomId)?.academic_year ??
      sequence?.academic_year ??
      mockDb.years.find((y) => y.school === auth.schoolId && y.is_active)?.id
    const inYear = new Set(
      mockDb.classrooms.filter((c) => c.academic_year === yearId).map((c) => c.id),
    )
    let subjects = mockDb.subjects.filter(
      (s) => s.school === auth.schoolId && inYear.has(s.classroom),
    )
    if (classroomId) {
      const cls = mockDb.classrooms.find((c) => c.id === classroomId && c.school === auth.schoolId)
      if (!cls) {
        return HttpResponse.json({ detail: 'Classe introuvable.' }, { status: 404 })
      }
      subjects = subjects.filter((s) => s.classroom === cls.id)
    }

    if (auth.user.role === 'TEACHER') {
      const teacherIds = getTeacherRecordIdsForUser(auth.user, auth.schoolId)
      subjects = subjects.filter((s) => teacherIds.includes(s.teacher))
    }

    const results: SubjectGradeStatusDto[] = subjects.map((subj) => {
      const classroom = mockDb.classrooms.find((c) => c.id === subj.classroom)!
      const teacher = mockDb.teachers.find((t) => t.id === subj.teacher)
      const totalStudents = mockDb.enrollments.filter(
        (e) => e.classroom === classroom.id && e.academic_year === classroom.academic_year,
      ).length
      const subjGrades = sequence
        ? mockDb.grades.filter(
            (g) =>
              g.school === auth.schoolId && g.subject === subj.id && g.sequence === sequence.id,
          )
        : []
      const gradedCount = subjGrades.length
      return {
        subject: subj.id,
        subject_name: subj.name,
        classroom: classroom.id,
        classroom_name: classroom.name,
        coefficient: subj.coefficient,
        teacher: subj.teacher,
        teacher_name: teacher ? `${teacher.first_name} ${teacher.last_name}`.trim() : '',
        teacher_section: teacher?.language_section ?? 'FR',
        graded_count: gradedCount,
        total_students: totalStudents,
        entry_status: classifyEntryStatus(gradedCount, totalStudents),
        class_average: computeProvisionalSubjectAverage(subjGrades.map((g) => g.value)),
        workflow_status: sequence
          ? getEffectiveWorkflowStatus(auth.schoolId, classroom.id, sequence.id, subj.id)
          : 'OPEN',
        can_edit:
          canUserEditSubject(auth.user, auth.schoolId, subj) &&
          (!sequence ||
            getEffectiveWorkflowStatus(auth.schoolId, classroom.id, sequence.id, subj.id) ===
              'OPEN'),
      }
    })

    return HttpResponse.json({
      sequence: sequence
        ? { id: sequence.id, number: sequence.number, trimester: sequence.trimester }
        : null,
      results,
    })
  }),
]
