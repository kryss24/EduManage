import { http, HttpResponse } from 'msw'
import type {
  AdminDashboardDto,
  DashboardActivityDto,
  DashboardAverageRangeDto,
  DashboardCashFlowDto,
  DashboardTuitionStatusDto,
  TeacherDashboardDto,
} from '../../api/types/dashboards'
import {
  computeProvisionalSubjectAverage,
  computeProvisionalWeightedAverage,
} from '../../utils/gradeCalculations'
import { applySimulation, mockDb } from '../db'
import { getTeacherAssignedClassroomIds, requireFeatureAccess } from '../helpers'
import { resolveCurrentSequenceForSchool } from './grades'
import { computeStudentTuition, resolveSchoolYearId } from './payments'

const RECENT_ACTIVITIES_LIMIT = 8

const AVERAGE_BOUNDS = [0, 10, 12, 14, 16, 20]
const TUITION_STATUS_ORDER = ['PAID', 'PARTIAL', 'PENDING', 'OVERDUE', 'UNCONFIGURED'] as const

const WORKFLOW_ACTION_LABELS = {
  SUBMITTED: 'soumises',
  VALIDATED: 'validées',
  RETURNED: 'renvoyées à corriger',
  PUBLISHED: 'publiées',
} as const

function forbidden() {
  return HttpResponse.json(
    { detail: "Vous n'avez pas la permission d'effectuer cette action." },
    { status: 403 },
  )
}

function yearSequences(schoolId: string, yearId: string) {
  return mockDb.sequences
    .filter((s) => s.school === schoolId && s.academic_year === yearId)
    .sort((a, b) => a.number - b.number)
}

/** Moyenne pondérée de chaque élève d'une classe pour une séquence. */
function studentAverages(classroomId: string, sequenceId: string): Map<string, number> {
  const coefficients = new Map(
    mockDb.subjects.filter((s) => s.classroom === classroomId).map((s) => [s.id, s.coefficient]),
  )
  const byStudent = new Map<string, { value: number; coefficient: number }[]>()
  for (const grade of mockDb.grades) {
    const coefficient = coefficients.get(grade.subject)
    if (grade.sequence !== sequenceId || coefficient === undefined) continue
    const list = byStudent.get(grade.student) ?? []
    list.push({ value: grade.value, coefficient })
    byStudent.set(grade.student, list)
  }
  const averages = new Map<string, number>()
  byStudent.forEach((grades, student) => {
    const average = computeProvisionalWeightedAverage(grades)
    if (average !== null) averages.set(student, average)
  })
  return averages
}

function countGenders(studentIds: string[]) {
  const ids = new Set(studentIds)
  const students = mockDb.students.filter((s) => ids.has(s.id))
  const girls = students.filter((s) => s.gender === 'F').length
  return { girls_count: girls, boys_count: students.length - girls }
}

/** Entrées et sorties de chaque mois de l'année scolaire, à la date du paiement. */
function buildCashFlow(
  schoolId: string,
  year: { id: string; start_date: string; end_date: string },
): DashboardCashFlowDto[] {
  const months: string[] = []
  const cursor = new Date(`${year.start_date.slice(0, 7)}-01T00:00:00Z`)
  while (cursor.toISOString().slice(0, 7) <= year.end_date.slice(0, 7)) {
    months.push(cursor.toISOString().slice(0, 7))
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  const total = (rows: { amount: number; paid_at: string }[], month: string) =>
    rows.reduce((sum, r) => sum + (r.paid_at.startsWith(month) ? r.amount : 0), 0)
  const payments = mockDb.payments.filter(
    (p) => p.school === schoolId && p.academic_year === year.id && p.status === 'VALID',
  )
  const salaries = mockDb.salaryPayments.filter((p) => p.school === schoolId)
  return months.map((month) => ({
    month,
    tuition_collected: total(payments, month),
    salaries_paid: total(salaries, month),
  }))
}

function buildDistribution(averages: number[]): DashboardAverageRangeDto[] {
  if (averages.length === 0) return []
  return AVERAGE_BOUNDS.slice(1).map((max, i) => {
    const min = AVERAGE_BOUNDS[i]!
    return {
      min,
      max,
      students_count: averages.filter((a) => a >= min && (a < max || max === 20)).length,
    }
  })
}

/** Journal lisible : ni nom d'élève, ni montant. */
function buildActivities(schoolId: string, yearId: string): DashboardActivityDto[] {
  const className = (id: string) => mockDb.classrooms.find((c) => c.id === id)?.name ?? ''
  const sequences = new Map(yearSequences(schoolId, yearId).map((s) => [s.id, s.number]))
  const activities: DashboardActivityDto[] = []

  for (const workflow of mockDb.gradeWorkflows) {
    const number = sequences.get(workflow.sequence)
    if (workflow.school !== schoolId || number === undefined) continue
    for (const step of workflow.history) {
      activities.push({
        id: step.id,
        label: `Notes de ${className(workflow.classroom)} ${WORKFLOW_ACTION_LABELS[step.action]}, séquence ${number}`,
        actor_name: step.actor_name,
        created_at: step.created_at,
      })
    }
  }

  for (const payment of mockDb.payments) {
    if (payment.school !== schoolId || payment.academic_year !== yearId) continue
    activities.push({
      id: payment.id,
      label: `Paiement de pension enregistré, ${className(payment.classroom)}`,
      actor_name: payment.recorded_by_name,
      created_at: payment.paid_at,
    })
    if (payment.cancelled_at) {
      activities.push({
        id: `${payment.id}-cancelled`,
        label: `Paiement de pension annulé, ${className(payment.classroom)}`,
        actor_name: payment.cancelled_by_name ?? payment.recorded_by_name,
        created_at: payment.cancelled_at,
      })
    }
  }

  return activities
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, RECENT_ACTIVITIES_LIMIT)
}

export const dashboardsHandlers = [
  http.get('/api/dashboards/admin/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'classrooms', 'L')
    if ('error' in auth) return auth.error
    if (!['SCHOOL_ADMIN', 'SUPER_ADMIN'].includes(auth.user.role)) return forbidden()

    const { schoolId } = auth
    const yearId = resolveSchoolYearId(
      schoolId,
      new URL(request.url).searchParams.get('academic_year'),
    )
    const year = mockDb.years.find((y) => y.id === yearId)
    if (!yearId || !year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }

    const classrooms = mockDb.classrooms
      .filter((c) => c.school === schoolId && c.academic_year === yearId)
      .map((c) => ({
        id: c.id,
        name: c.name,
        order: mockDb.levels.find((l) => l.id === c.level)?.order ?? 999,
      }))
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'fr'))
    const enrollments = mockDb.enrollments.filter(
      (e) => e.school === schoolId && e.academic_year === yearId,
    )

    // Seules les classes publiées comptent : une saisie en cours fausserait la moyenne
    const publishedAverages: number[] = []
    const averagesByStudent = new Map<string, number[]>()
    const averagesByClassroom = new Map<string, number[]>()
    const evolution = yearSequences(schoolId, yearId).flatMap((sequence) => {
      const published = mockDb.gradeWorkflows.filter(
        (w) => w.school === schoolId && w.sequence === sequence.id && w.status === 'PUBLISHED',
      )
      const averages = published.flatMap((w) => {
        const byStudent = studentAverages(w.classroom, sequence.id)
        byStudent.forEach((average, student) => {
          averagesByStudent.set(student, [...(averagesByStudent.get(student) ?? []), average])
        })
        const values = [...byStudent.values()]
        averagesByClassroom.set(w.classroom, [
          ...(averagesByClassroom.get(w.classroom) ?? []),
          ...values,
        ])
        return values
      })
      const average = computeProvisionalSubjectAverage(averages)
      if (average === null) return []
      publishedAverages.push(...averages)
      return [
        {
          sequence_id: sequence.id,
          sequence_number: sequence.number,
          label: `Séq. ${sequence.number}`,
          average,
          published_classrooms_count: published.length,
        },
      ]
    })

    const allTuitions = enrollments.map((e) => computeStudentTuition(schoolId, e.student, yearId))
    const statuses: DashboardTuitionStatusDto[] = TUITION_STATUS_ORDER.map((status) => ({
      status,
      students_count: allTuitions.filter((t) => t?.overall_status === status).length,
    })).filter((s) => s.students_count > 0)
    const tuitions = allTuitions.filter((t) => t?.has_fee_config)
    const sum = (key: 'total_due' | 'total_paid' | 'total_remaining') =>
      tuitions.reduce((total, t) => total + (t?.[key] ?? 0), 0)
    const totalExpected = sum('total_due')
    const totalCollected = sum('total_paid')

    const body: AdminDashboardDto = {
      academic_year: yearId,
      academic_year_label: year.label,
      available_years: mockDb.years
        .filter((y) => y.school === schoolId)
        .sort((a, b) => b.start_date.localeCompare(a.start_date))
        .map(({ id, label, is_active, is_archived }) => ({ id, label, is_active, is_archived })),
      students_count: new Set(enrollments.map((e) => e.student)).size,
      ...countGenders(enrollments.map((e) => e.student)),
      teachers_count: mockDb.teachers.filter((t) => t.school === schoolId && t.is_active).length,
      classrooms_count: classrooms.length,
      school_average: computeProvisionalSubjectAverage(publishedAverages),
      evolution,
      headcounts: classrooms.map((c) => {
        const studentIds = enrollments.filter((e) => e.classroom === c.id).map((e) => e.student)
        return {
          classroom: c.id,
          classroom_name: c.name,
          students_count: studentIds.length,
          ...countGenders(studentIds),
          average: computeProvisionalSubjectAverage(averagesByClassroom.get(c.id) ?? []),
        }
      }),
      tuition: {
        total_expected: totalExpected,
        total_collected: totalCollected,
        total_remaining: sum('total_remaining'),
        recovery_rate:
          totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0,
        overdue_students_count: tuitions.filter((t) => t?.overall_status === 'OVERDUE').length,
        statuses,
      },
      cash_flow: buildCashFlow(schoolId, year),
      average_distribution: buildDistribution(
        [...averagesByStudent.values()].map((list) => computeProvisionalSubjectAverage(list) ?? 0),
      ),
      grade_progress: classrooms
        .filter((c) => enrollments.some((e) => e.classroom === c.id))
        .map((c) => {
          const subjectIds = new Set(
            mockDb.subjects.filter((s) => s.classroom === c.id).map((s) => s.id),
          )
          return {
            classroom: c.id,
            classroom_name: c.name,
            sequences: yearSequences(schoolId, yearId).map((sequence) => {
              const status =
                mockDb.gradeWorkflows.find(
                  (w) => w.classroom === c.id && w.sequence === sequence.id,
                )?.status ?? 'OPEN'
              const hasGrades = mockDb.grades.some(
                (g) => g.sequence === sequence.id && subjectIds.has(g.subject),
              )
              return {
                sequence: sequence.id,
                sequence_number: sequence.number,
                status: status === 'OPEN' && !hasGrades ? ('EMPTY' as const) : status,
              }
            }),
          }
        }),
      recent_activities: buildActivities(schoolId, yearId),
    }
    return HttpResponse.json(body)
  }),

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
