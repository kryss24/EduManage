import { http, HttpResponse } from 'msw'
import type { TeacherDashboardDto } from '../../../api/types/dashboards'
import { computeProvisionalSubjectAverage } from '../../../utils/gradeCalculations'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess, getTeacherAssignedClassroomIds } from '../../helpers'
import { resolveCurrentSequenceForSchool } from '../grades/helpers'
import { forbidden, yearSequences } from './helpers'

export const teacherDashboardHandlers = [
  http.get('/api/dashboards/teacher/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'grades', 'E')
    if ('error' in auth) return auth.error
    if (auth.user.role !== 'TEACHER') return forbidden()

    const { schoolId, user } = auth
    const sequence = resolveCurrentSequenceForSchool(schoolId)
    const year = mockDb.years.find((y) => y.school === schoolId && y.is_active)
    const sequences = year ? yearSequences(schoolId, year.id) : []
    const teacherIds = mockDb.teachers
      .filter((t) => t.school === schoolId && t.user === user.id)
      .map((t) => t.id)
    const assignedIds = getTeacherAssignedClassroomIds(user, schoolId)

    const classrooms = mockDb.classrooms
      .filter((c) => assignedIds.includes(c.id) && c.academic_year === year?.id)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((classroom) => {
        const studentsCount = mockDb.enrollments.filter((e) => e.classroom === classroom.id).length
        return {
          classroom: classroom.id,
          classroom_name: classroom.name,
          students_count: studentsCount,
          workflow_status:
            mockDb.gradeWorkflows.find(
              (w) => w.classroom === classroom.id && w.sequence === sequence?.id,
            )?.status ?? ('OPEN' as const),
          subjects: mockDb.subjects
            .filter((s) => s.classroom === classroom.id && teacherIds.includes(s.teacher))
            .map((subject) => {
              const grades = mockDb.grades.filter((g) => g.subject === subject.id)
              return {
                subject: subject.id,
                subject_name: subject.name,
                entered_count: grades.filter((g) => g.sequence === sequence?.id).length,
                expected_count: studentsCount,
                evolution: sequences.flatMap((seq) => {
                  const values = grades.filter((g) => g.sequence === seq.id).map((g) => g.value)
                  // Une grille incomplète ne donne pas encore de tendance
                  if (values.length === 0 || values.length < studentsCount) return []
                  return [
                    {
                      sequence_id: seq.id,
                      sequence_number: seq.number,
                      label: `Séq. ${seq.number}`,
                      average: computeProvisionalSubjectAverage(values),
                    },
                  ]
                }),
              }
            }),
        }
      })

    const subjects = classrooms.flatMap((c) => c.subjects)
    const body: TeacherDashboardDto = {
      academic_year: year?.id ?? null,
      academic_year_label: year?.label ?? null,
      sequence: sequence
        ? {
            id: sequence.id,
            number: sequence.number,
            start_date: sequence.start_date,
            end_date: sequence.end_date,
          }
        : null,
      classrooms_count: classrooms.length,
      students_count: classrooms.reduce((total, c) => total + c.students_count, 0),
      entered_count: subjects.reduce((total, s) => total + s.entered_count, 0),
      expected_count: subjects.reduce((total, s) => total + s.expected_count, 0),
      classrooms,
    }
    return HttpResponse.json(body)
  }),
]
