import type { AcademicYearDto, ClassroomDto, LevelDto, SequenceDto } from '../api/generated/schema'
import type { SchoolOption } from '../api/types/contracts'
import type { AuthUser, UserRole } from '../types/auth'

export interface MockUserRecord extends AuthUser {
  password: string
  schoolId: string | null
  isActive: boolean
  assignedClassroomIds: string[]
}

export interface MockDatabaseState {
  schools: SchoolOption[]
  users: MockUserRecord[]
  years: AcademicYearDto[]
  sequences: SequenceDto[]
  levels: LevelDto[]
  classrooms: ClassroomDto[]
  sequencesWithGrades: Set<string>
  classroomsWithDependencies: Set<string>
  failedAttemptsByEmail: Record<string, number>
  activeRefreshUserByToken: Map<string, string>
}

export const DEMO_PASSWORD = 'DemoPassword2026!'

const SCHOOL_A_ID = '11111111-1111-4111-8111-111111111101'
const SCHOOL_B_ID = '11111111-1111-4111-8111-111111111102'

const FIRST_NAMES_M = ['Jean', 'Paul', 'Pierre', 'Emmanuel', 'Samuel', 'Patrick', 'Hervé', 'Boris']
const FIRST_NAMES_F = ['Marie', 'Grace', 'Esther', 'Chantal', 'Sandrine', 'Pauline', 'Nadège', 'Carine']
const LAST_NAMES = ['Nkomo', 'Mballa', 'Ngo', 'Fotso', 'Kamga', 'Tchoumi', 'Ewane', 'Fouda']

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function deterministicUuid(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, '0')
  return `${prefix}-0000-4000-8000-${hex}`
}

const LEVEL_NAMES = ['CP1', 'CP2', 'CE1', 'CE2', 'CM1', 'CM2'] as const

const SEQUENCE_DATES: ReadonlyArray<readonly [string, string]> = [
  ['2025-09-01', '2025-10-24'],
  ['2025-10-27', '2025-12-19'],
  ['2026-01-05', '2026-02-13'],
  ['2026-02-16', '2026-03-27'],
  ['2026-03-30', '2026-05-08'],
  ['2026-05-11', '2026-06-30'],
]

export const DEMO_ACCOUNT_PRESETS: ReadonlyArray<{
  role: UserRole
  label: string
  email: string
  schoolName: string
}> = [
  {
    role: 'SCHOOL_ADMIN',
    label: "Administrateur d'école",
    email: 'admin@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'TEACHER',
    label: 'Enseignant (CP1 / CP2)',
    email: 'enseignant.cp1.fr@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'CASHIER',
    label: 'Caissier',
    email: 'caisse@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'PARENT',
    label: 'Parent',
    email: 'parent@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'SUPER_ADMIN',
    label: 'Super administrateur',
    email: 'superadmin@edumanage.test',
    schoolName: 'Multi-écoles',
  },
]

export function createInitialMockDb(): MockDatabaseState {
  const rng = mulberry32(20252026)
  const pickName = (male: boolean) => {
    const firstList = male ? FIRST_NAMES_M : FIRST_NAMES_F
    const first = firstList[Math.floor(rng() * firstList.length)] ?? firstList[0]!
    const last = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)] ?? LAST_NAMES[0]!
    return { first, last }
  }

  const now = '2025-08-15T09:00:00Z'

  const schools: SchoolOption[] = [
    {
      id: SCHOOL_A_ID,
      name: '[DEMO] École Les Palmiers',
      city: 'Douala',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
    },
    {
      id: SCHOOL_B_ID,
      name: '[DEMO] École Horizon',
      city: 'Yaoundé',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
    },
  ]

  const yearAId = deterministicUuid('22222222', 1)
  const yearAArchivedId = deterministicUuid('22222222', 2)
  const yearBId = deterministicUuid('22222222', 3)

  const years: AcademicYearDto[] = [
    {
      id: yearAId,
      school: SCHOOL_A_ID,
      label: '2025-2026',
      start_date: '2025-09-01',
      end_date: '2026-06-30',
      is_active: true,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
    {
      id: yearAArchivedId,
      school: SCHOOL_A_ID,
      label: '2024-2025',
      start_date: '2024-09-02',
      end_date: '2025-06-28',
      is_active: false,
      is_archived: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: yearBId,
      school: SCHOOL_B_ID,
      label: '2025-2026',
      start_date: '2025-09-01',
      end_date: '2026-06-30',
      is_active: true,
      is_archived: false,
      created_at: now,
      updated_at: now,
    },
  ]

  const sequences: SequenceDto[] = []
  const sequencesWithGrades = new Set<string>()
  let seqCounter = 1

  for (const [schoolId, yId] of [
    [SCHOOL_A_ID, yearAId],
    [SCHOOL_B_ID, yearBId],
  ] as const) {
    SEQUENCE_DATES.forEach(([start_date, end_date], idx) => {
      const number = idx + 1
      const id = deterministicUuid('33333333', seqCounter++)
      sequences.push({
        id,
        school: schoolId,
        academic_year: yId,
        number,
        trimester: Math.floor((number + 1) / 2),
        start_date,
        end_date,
        created_at: now,
        updated_at: now,
      })
      if (number <= 2) {
        sequencesWithGrades.add(id)
      }
    })
  }

  const levels: LevelDto[] = []
  const levelBySchoolAndName = new Map<string, LevelDto>()
  let levelCounter = 1

  for (const schoolId of [SCHOOL_A_ID, SCHOOL_B_ID]) {
    LEVEL_NAMES.forEach((name, idx) => {
      const level: LevelDto = {
        id: deterministicUuid('44444444', levelCounter++),
        school: schoolId,
        name,
        order: idx + 1,
        created_at: now,
        updated_at: now,
      }
      levels.push(level)
      levelBySchoolAndName.set(`${schoolId}:${name}`, level)
    })
  }

  const classrooms: ClassroomDto[] = []
  const classroomsWithDependencies = new Set<string>()
  let classCounter = 1

  // École Les Palmiers : CP1..CM2 (avec élèves) + CM2 B (sans dépendances, supprimable en démo)
  LEVEL_NAMES.forEach((name) => {
    const level = levelBySchoolAndName.get(`${SCHOOL_A_ID}:${name}`)!
    const id = deterministicUuid('55555555', classCounter++)
    classrooms.push({
      id,
      school: SCHOOL_A_ID,
      academic_year: yearAId,
      academic_year_label: '2025-2026',
      level: level.id,
      level_name: level.name,
      name,
      students_count: 15,
      created_at: now,
      updated_at: now,
    })
    classroomsWithDependencies.add(id)
  })

  const cm2LevelA = levelBySchoolAndName.get(`${SCHOOL_A_ID}:CM2`)!
  classrooms.push({
    id: deterministicUuid('55555555', classCounter++),
    school: SCHOOL_A_ID,
    academic_year: yearAId,
    academic_year_label: '2025-2026',
    level: cm2LevelA.id,
    level_name: cm2LevelA.name,
    name: 'CM2 B',
    students_count: 0,
    created_at: now,
    updated_at: now,
  })

  // École Horizon : CP1..CM2
  LEVEL_NAMES.forEach((name) => {
    const level = levelBySchoolAndName.get(`${SCHOOL_B_ID}:${name}`)!
    const id = deterministicUuid('55555555', classCounter++)
    classrooms.push({
      id,
      school: SCHOOL_B_ID,
      academic_year: yearBId,
      academic_year_label: '2025-2026',
      level: level.id,
      level_name: level.name,
      name,
      students_count: 15,
      created_at: now,
      updated_at: now,
    })
    classroomsWithDependencies.add(id)
  })

  const teacherNameA = pickName(false)
  const parentNameA = pickName(true)
  const teacherClassroomIdsA = classrooms
    .filter((c) => c.school === SCHOOL_A_ID && (c.name === 'CP1' || c.name === 'CP2'))
    .map((c) => c.id)

  const users: MockUserRecord[] = [
    {
      id: deterministicUuid('10000000', 1),
      email: 'superadmin@edumanage.test',
      first_name: 'Super',
      last_name: 'Administrateur',
      role: 'SUPER_ADMIN',
      phone: '+237 670000001',
      password: DEMO_PASSWORD,
      schoolId: null,
      isActive: true,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 2),
      email: 'admin@ecole-demo-a.test',
      first_name: 'Paul',
      last_name: 'Mbarga',
      role: 'SCHOOL_ADMIN',
      phone: '+237 670000002',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 3),
      email: 'enseignant.cp1.fr@ecole-demo-a.test',
      first_name: teacherNameA.first,
      last_name: teacherNameA.last,
      role: 'TEACHER',
      phone: '+237 670000003',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      assignedClassroomIds: teacherClassroomIdsA,
    },
    {
      id: deterministicUuid('10000000', 4),
      email: 'caisse@ecole-demo-a.test',
      first_name: 'Nadine',
      last_name: 'Bisso',
      role: 'CASHIER',
      phone: '+237 670000004',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 5),
      email: 'parent@ecole-demo-a.test',
      first_name: parentNameA.first,
      last_name: parentNameA.last,
      role: 'PARENT',
      phone: '+237 670000005',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_A_ID,
      isActive: true,
      assignedClassroomIds: [],
    },
    {
      id: deterministicUuid('10000000', 6),
      email: 'admin@ecole-demo-b.test',
      first_name: 'Claire',
      last_name: 'Etoundi',
      role: 'SCHOOL_ADMIN',
      phone: '+237 670000006',
      password: DEMO_PASSWORD,
      schoolId: SCHOOL_B_ID,
      isActive: true,
      assignedClassroomIds: [],
    },
  ]

  return {
    schools,
    users,
    years,
    sequences,
    levels,
    classrooms,
    sequencesWithGrades,
    classroomsWithDependencies,
    failedAttemptsByEmail: {},
    activeRefreshUserByToken: new Map<string, string>(),
  }
}
