import type {
  PlatformModuleUsageDto,
  PlatformRoleUsageDto,
  PlatformStep,
} from '../../../api/types/platform'
import type { SchoolDto } from '../../../api/types/schoolsUsers'
import { mockDb } from '../../db'
import { SCHOOL_A_ID, SCHOOL_B_ID, SCHOOL_C_ID } from '../../seed/constants'
import { FRESH_SCHOOL_ID, STUCK_SCHOOL_ID } from '../../seed/newSchools'

/*
 * Usage simulé : les écoles de démonstration n'ont pas de vrai journal.
 * Le total de la dernière semaine est celui des personnes actives des écoles.
 */
const DAY_MS = 86_400_000

interface Profile {
  quietDays: number
  activeUsers: number
  /** Jours entre la création de l'école et chaque étape, dans l'ordre de `STEP_KEYS`. */
  stepDays: number[]
}

const PROFILES: Record<string, Profile> = {
  [SCHOOL_A_ID]: { quietDays: 0, activeUsers: 41, stepDays: [1, 2, 3, 24, 9, 46, 48] },
  [SCHOOL_B_ID]: { quietDays: 1, activeUsers: 27, stepDays: [2, 4, 4, 31, 12, 58, 61] },
  [SCHOOL_C_ID]: { quietDays: 12, activeUsers: 0, stepDays: [3, 9, 11, 0, 0, 0, 0] },
  [STUCK_SCHOOL_ID]: { quietDays: 29, activeUsers: 0, stepDays: [] },
  [FRESH_SCHOOL_ID]: { quietDays: 0, activeUsers: 1, stepDays: [] },
}

const STEP_KEYS: PlatformStep[] = [
  'classrooms',
  'students',
  'teachers',
  'grades',
  'payment',
  'results',
  'parent',
]

/** Une étape est franchie si l'école a vraiment ces données dans la démonstration. */
function reached(schoolId: string): Record<PlatformStep, boolean> {
  const has = (rows: { school: string }[]) => rows.some((row) => row.school === schoolId)
  return {
    classrooms: has(mockDb.classrooms),
    students: has(mockDb.enrollments),
    teachers: has(mockDb.teachers),
    grades: has(mockDb.grades),
    payment: has(mockDb.payments),
    results: has(mockDb.gradeWorkflows.filter((item) => item.status === 'PUBLISHED')),
    parent: has(mockDb.guardians.filter((item) => item.user)),
  }
}

export function schoolUsage(school: SchoolDto) {
  const profile = PROFILES[school.id]
  const done = reached(school.id)
  const start = new Date(school.created_at).getTime()
  const at = (days: number) => new Date(start + days * DAY_MS).toISOString()
  return {
    created_at: school.created_at,
    last_activity_at: profile
      ? new Date(Date.now() - profile.quietDays * DAY_MS).toISOString()
      : null,
    active_users_count: school.is_active ? (profile?.activeUsers ?? 0) : 0,
    steps: Object.fromEntries(
      STEP_KEYS.map((key, i) => [key, done[key] ? at(profile?.stepDays[i] ?? 0) : null]),
    ) as Record<PlatformStep, string | null>,
  }
}

export function lastWeeks(count = 12): string[] {
  const today = new Date()
  const monday = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate() - ((today.getUTCDay() + 6) % 7),
  )
  return Array.from({ length: count }, (_, i) =>
    new Date(monday - (count - 1 - i) * 7 * DAY_MS).toISOString().slice(0, 10),
  )
}

export const ROLE_USAGE: PlatformRoleUsageDto[] = [
  { role: 'SCHOOL_ADMIN', accounts_count: 6, weekly_active: [2, 2, 3, 3, 3, 4, 4, 3, 4, 4, 4, 4] },
  { role: 'TEACHER', accounts_count: 12, weekly_active: [1, 3, 4, 6, 6, 8, 9, 7, 8, 9, 10, 9] },
  { role: 'CASHIER', accounts_count: 3, weekly_active: [2, 2, 2, 2, 3, 2, 2, 3, 2, 2, 3, 2] },
  {
    role: 'PARENT',
    accounts_count: 118,
    weekly_active: [0, 0, 3, 6, 11, 14, 38, 44, 29, 31, 47, 54],
  },
]

const usage = (
  module: PlatformModuleUsageDto['module'],
  schools_count: number,
  actions_count: number,
  errors_count: number,
  response_ms: number | null,
): PlatformModuleUsageDto => ({ module, schools_count, actions_count, errors_count, response_ms })

export const MODULE_USAGE: PlatformModuleUsageDto[] = [
  usage('students', 3, 214, 0, 310),
  usage('teachers', 3, 46, 0, 280),
  usage('timetable', 1, 64, 0, 270),
  usage('attendance', 1, 88, 0, 260),
  usage('grades', 2, 3862, 3, 420),
  usage('offline_grades', 1, 318, 7, 640),
  usage('report_cards', 2, 181, 0, 1840),
  usage('payments', 2, 296, 1, 360),
  usage('salaries', 1, 14, 0, 290),
  usage('financial_reports', 2, 37, 0, 1210),
  usage('parent_space', 2, 1274, 0, 250),
  usage('notices', 2, 23, 0, 240),
  usage('support_requests', 1, 9, 0, 260),
  usage('school_logo', 0, 0, 0, null),
  usage('honor_roll', 0, 0, 0, null),
]

const SCHOOL_DAY = [0, 41, 262, 214, 158, 63]
export const BUSY_HOURS: number[][] = [
  SCHOOL_DAY,
  [0, 38, 240, 201, 171, 58],
  [1, 35, 188, 122, 140, 66],
  [0, 44, 251, 220, 163, 71],
  [0, 39, 274, 236, 149, 92],
  [2, 12, 74, 61, 88, 79],
  [1, 4, 19, 33, 97, 104],
]
