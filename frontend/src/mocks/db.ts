import { delay, HttpResponse } from 'msw'
import type { FeatureKey, PermissionsMap, UserRole } from '../types/auth'
import { inSpace, pendingSpacesOf, postsOf, spacesOf, isRoleClosed } from './spaces'
import { createInitialMockDb, type MockDatabaseState, type MockUserRecord } from './seed'

export type ErrorSimulationMode = 'none' | 'server-500' | 'forbidden-403' | 'network-error'

export interface SimulationConfig {
  latencyMs: number
  errorMode: ErrorSimulationMode
  /** La prochaine synchronisation trouve une note modifiée entre-temps. */
  gradeConflict: boolean
}

export const FEATURE_MATRIX: Record<UserRole, PermissionsMap> = {
  SUPER_ADMIN: {
    tenants: 'A',
    school_settings: 'A',
    classrooms: 'A',
    students: 'A',
    teachers: 'A',
    grades: 'A',
    attendance: 'A',
    report_cards: 'A',
    tuition_payments: 'A',
    teacher_salaries: 'A',
    financial_reports: 'A',
    communications: 'A',
  },
  SCHOOL_ADMIN: {
    tenants: '-',
    school_settings: 'A',
    classrooms: 'A',
    students: 'A',
    teachers: 'A',
    grades: 'A',
    attendance: 'A',
    report_cards: 'A',
    tuition_payments: 'A',
    teacher_salaries: 'A',
    financial_reports: 'A',
    communications: 'A',
  },
  TEACHER: {
    tenants: '-',
    school_settings: '-',
    classrooms: 'L',
    students: 'L',
    teachers: 'L',
    grades: 'E',
    attendance: 'E',
    report_cards: 'L',
    tuition_payments: '-',
    teacher_salaries: '-',
    financial_reports: '-',
    communications: 'E',
  },
  PARENT: {
    tenants: '-',
    school_settings: '-',
    classrooms: '-',
    students: 'L',
    teachers: '-',
    grades: '-',
    attendance: '-',
    report_cards: '-',
    tuition_payments: 'L',
    teacher_salaries: '-',
    financial_reports: '-',
    communications: 'L',
  },
  CASHIER: {
    tenants: '-',
    school_settings: '-',
    classrooms: '-',
    students: '-',
    teachers: '-',
    grades: '-',
    attendance: '-',
    report_cards: '-',
    tuition_payments: 'E',
    teacher_salaries: 'E',
    financial_reports: 'L',
    communications: '-',
  },
}

const RANK = { '-': 0, L: 1, E: 2, A: 3 } as const

export function userHasFeature(
  role: UserRole,
  feature: FeatureKey,
  required: 'L' | 'E' | 'A',
): boolean {
  const level = FEATURE_MATRIX[role][feature]
  return RANK[level] >= RANK[required]
}

export let mockDb: MockDatabaseState = createInitialMockDb()

let simulationConfig: SimulationConfig = {
  latencyMs: 120,
  errorMode: 'none',
  gradeConflict: false,
}

// Au-delà de tous les identifiants des données initiales
let idSeq = 1_000_000
export function nextMockUuid(prefix: string): string {
  idSeq += 1
  return `${prefix}-0000-4000-8000-${idSeq.toString(16).padStart(12, '0')}`
}

export function resetMockDb(options?: Partial<SimulationConfig>): void {
  mockDb = createInitialMockDb()
  if (options) {
    simulationConfig = { ...simulationConfig, ...options }
  }
}

export function getSimulationConfig(): SimulationConfig {
  return { ...simulationConfig }
}

export function setSimulationConfig(next: Partial<SimulationConfig>): void {
  simulationConfig = { ...simulationConfig, ...next }
}

export async function applySimulation(skipErrorSimulation = false): Promise<Response | null> {
  if (simulationConfig.latencyMs > 0) {
    await delay(simulationConfig.latencyMs)
  }
  // Les réponses simulées naissent dans la page : sans réseau, elles échouent comme les vraies
  if (!navigator.onLine) return HttpResponse.error()
  if (skipErrorSimulation || simulationConfig.errorMode === 'none') {
    return null
  }
  if (simulationConfig.errorMode === 'network-error') {
    return HttpResponse.error()
  }
  if (simulationConfig.errorMode === 'forbidden-403') {
    return HttpResponse.json({ detail: 'Accès refusé (simulation 403).' }, { status: 403 })
  }
  return HttpResponse.json(
    { detail: 'Erreur interne du serveur (simulation 500).' },
    { status: 500 },
  )
}

/** Écoles où ce compte est relié à une fiche de parent. */
export function parentSchoolIds(user: MockUserRecord): string[] {
  const linked = new Set(mockDb.guardians.filter((g) => g.user === user.id).map((g) => g.school))
  return mockDb.schools
    .filter((s) => s.is_active && (s.id === user.schoolId || linked.has(s.id)))
    .filter((s) => !isRoleClosed(user.id, s.id, 'PARENT'))
    .map((s) => s.id)
}

/** Écoles où l'enseignant a une fiche active et acceptée. */
export function teacherSchoolIds(user: MockUserRecord): string[] {
  const records = mockDb.teachers.filter((t) => t.user === user.id)
  const linked = new Set(records.filter((t) => t.is_active).map((t) => t.school))
  // Compte créé sans fiche d'enseignant : il ne connaît que son école
  if (records.length === 0 && user.schoolId) linked.add(user.schoolId)
  return mockDb.schools
    .filter((s) => s.is_active && linked.has(s.id) && !isRoleClosed(user.id, s.id, 'TEACHER'))
    .map((s) => s.id)
}

export function buildMockAuthPayload(user: MockUserRecord) {
  const school = user.schoolId ? (mockDb.schools.find((s) => s.id === user.schoolId) ?? null) : null
  return {
    user: {
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role: user.role,
      phone: user.phone,
    },
    school: school
      ? {
          id: school.id,
          name: school.name,
          currency: school.currency,
          timezone: school.timezone,
        }
      : null,
    permissions: FEATURE_MATRIX[user.role],
    spaces: spacesOf(user.id),
    pending_spaces: pendingSpacesOf(user.id),
    posts: postsOf(user.id),
  }
}

export function authenticateBearer(request: Request): MockUserRecord | null {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }
  const token = authHeader.slice('Bearer '.length).trim()
  if (!token.startsWith('mock-access-')) {
    return null
  }
  const parts = token.split('::')
  const userId = parts[1]
  if (!userId) return null
  const account = mockDb.users.find((u) => u.id === userId)
  if (!account || !account.isActive) return null
  const user = inSpace(account, request.headers.get('X-Space'))
  if (user.role !== 'SUPER_ADMIN') {
    const school = user.schoolId ? mockDb.schools.find((s) => s.id === user.schoolId) : null
    if (!school || !school.is_active) return null
  }
  return user
}
