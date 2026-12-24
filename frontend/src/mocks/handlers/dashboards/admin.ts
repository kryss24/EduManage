import { http, HttpResponse } from 'msw'
import type { DashboardTuitionStatusDto, AdminDashboardDto } from '../../../api/types/dashboards'
import { computeProvisionalSubjectAverage } from '../../../utils/gradeCalculations'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { resolveSchoolYearId, computeStudentTuition } from '../payments'
import {
  forbidden,
  yearSequences,
  studentAverages,
  TUITION_STATUS_ORDER,
  countGenders,
  buildCashFlow,
  buildDistribution,
  buildActivities,
} from './helpers'

export const adminDashboardHandlers = [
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
]
