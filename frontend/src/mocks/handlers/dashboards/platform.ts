import { http, HttpResponse } from 'msw'
import type { PlatformDashboardDto, PlatformSchoolDto } from '../../../api/types/platform'
import type { SchoolDto, SchoolPlan } from '../../../api/types/schoolsUsers'
import { applySimulation, mockDb } from '../../db'
import { requireFeatureAccess } from '../../helpers'
import { BUSY_HOURS, lastWeeks, MODULE_USAGE, ROLE_USAGE, schoolUsage } from './platformUsage'

/** Mêmes limites que `backend/apps/tenants/plans.py`. */
const PLAN_LIMITS: Record<SchoolPlan, { classrooms: number | null; students: number | null }> = {
  STARTER: { classrooms: 6, students: 200 },
  STANDARD: { classrooms: 15, students: 600 },
  PREMIUM: { classrooms: null, students: null },
}

function summarize(school: SchoolDto): PlatformSchoolDto {
  const year = mockDb.years.find((item) => item.school === school.id && item.is_active)
  const inYear = (row: { school: string; academic_year: string }) =>
    row.school === school.id && row.academic_year === year?.id
  const limits = PLAN_LIMITS[school.plan]
  return {
    id: school.id,
    name: school.name,
    city: school.city,
    currency: school.currency,
    timezone: school.timezone,
    plan: school.plan,
    is_active: school.is_active,
    academic_year_label: year?.label ?? null,
    classrooms_count: mockDb.classrooms.filter(inYear).length,
    students_count: mockDb.enrollments.filter(inYear).length,
    teachers_count: mockDb.teachers.filter((t) => t.school === school.id && t.is_active).length,
    classrooms_limit: limits.classrooms,
    students_limit: limits.students,
    ...schoolUsage(school),
  }
}

export const platformDashboardHandlers = [
  http.get('/api/dashboards/platform/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'tenants', 'L', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const schools = mockDb.schools
      .map(summarize)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    const active = schools.filter((school) => school.is_active)
    const isOpen = new Set(active.map((school) => school.id))
    const people = (rows: { id: string; school: string; user: string | null }[]) =>
      new Set(rows.filter((row) => isOpen.has(row.school)).map((row) => row.user ?? row.id)).size

    return HttpResponse.json({
      active_schools_count: active.length,
      inactive_schools_count: schools.length - active.length,
      students_count: active.reduce((total, school) => total + school.students_count, 0),
      teachers_count: people(mockDb.teachers.filter((teacher) => teacher.is_active)),
      parents_count: ROLE_USAGE.find(({ role }) => role === 'PARENT')!.accounts_count,
      schools,
      weeks: lastWeeks(),
      roles: ROLE_USAGE,
      modules: MODULE_USAGE,
      busy_hours: BUSY_HOURS,
    } satisfies PlatformDashboardDto)
  }),
]
