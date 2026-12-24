import type { AcademicYearDto, ClassroomDto, LevelDto, SequenceDto } from '../api/generated/schema'
import type { GradeWorkflowHistoryAction, GradeWorkflowStatus } from '../api/types/grades'
import type { ParentNotificationCategory, ParentSupportStatus } from '../api/types/parent'
import type { PaymentMethod, PaymentRecordStatus } from '../api/types/payments'
import type { SchoolNoticeStatus } from '../api/types/schoolNotices'
import type { SchoolSettingsValues } from '../api/types/schoolSettings'
import type { SchoolDto } from '../api/types/schoolsUsers'
import type {
  GuardianRelationship,
  StudentGender,
} from '../api/types/students'
import type { LanguageSection } from '../api/types/teachersSubjects'
import type { AuthUser, UserRole } from '../types/auth'

export interface MockUserRecord extends AuthUser {
  password: string
  schoolId: string | null
  isActive: boolean
  dateJoined: string
  assignedClassroomIds: string[]
}

export interface MockTeacherRecord {
  id: string
  school: string
  user: string | null
  first_name: string
  last_name: string
  email: string
  phone: string
  language_section: LanguageSection
  is_active: boolean
  monthly_salary: number | null
  created_at: string
  updated_at: string
}

export interface MockClassroomTeacherRecord {
  id: string
  school: string
  classroom: string
  teacher: string
  section: LanguageSection
}

export interface MockSubjectRecord {
  id: string
  school: string
  classroom: string
  teacher: string
  name: string
  coefficient: number
  created_at: string
  updated_at: string
}

export interface MockStudentRecord {
  id: string
  school: string
  matricule: string
  first_name: string
  last_name: string
  birth_date: string
  gender: StudentGender
  photo_url: string | null
  created_at: string
  updated_at: string
}

export interface MockEnrollmentRecord {
  id: string
  school: string
  student: string
  classroom: string
  academic_year: string
}

export interface MockGuardianRecord {
  id: string
  school: string
  user: string | null
  first_name: string
  last_name: string
  phone: string
  email: string
}

export interface MockStudentGuardianRecord {
  id: string
  school: string
  student: string
  guardian: string
  relationship: GuardianRelationship
}

export interface MockFeeInstallmentRecord {
  id: string
  order: number
  label: string
  amount: number
  due_date: string
}

export interface MockFeeConfigRecord {
  id: string
  school: string
  academic_year: string
  classroom: string
  total_amount: number
  installments: MockFeeInstallmentRecord[]
  created_at: string
  updated_at: string
}

export interface MockGradeRecord {
  id: string
  school: string
  student: string
  subject: string
  sequence: string
  value: number
  entered_by: string
  updated_at: string
}

export interface MockPaymentRecord {
  id: string
  receipt_number: string
  school: string
  academic_year: string
  classroom: string
  student: string
  installment: string
  amount: number
  payment_method: PaymentMethod
  note: string
  status: PaymentRecordStatus
  paid_at: string
  recorded_by_name: string
  cancelled_at: string | null
  cancelled_by_name: string | null
  cancellation_reason: string | null
}

export interface MockGradeWorkflowHistoryItem {
  id: string
  action: GradeWorkflowHistoryAction
  from_status: GradeWorkflowStatus
  to_status: GradeWorkflowStatus
  actor_name: string
  comment: string | null
  created_at: string
}

export interface MockGradeWorkflowRecord {
  classroom: string
  sequence: string
  school: string
  status: GradeWorkflowStatus
  last_return_comment: string | null
  submitted_by_name: string | null
  submitted_at: string | null
  validated_by_name: string | null
  validated_at: string | null
  published_by_name: string | null
  published_at: string | null
  history: MockGradeWorkflowHistoryItem[]
}

export interface MockPasswordResetToken {
  userId: string
  expiresAt: number
}

export interface MockSalaryPaymentRecord {
  id: string
  reference: string
  school: string
  teacher: string
  month: string
  amount: number
  payment_method: PaymentMethod
  note: string
  status: 'PAID'
  paid_at: string
  recorded_by_name: string
}

export interface MockDocumentExportJob {
  job_id: string
  school: string
  classroom: string
  classroom_name: string
  sequence: string
  sequence_number: number
  polls: number
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED'
  progress: number
  total_students: number
  processed_students: number
  filename: string | null
  error: string | null
}

export interface MockParentSupportRecord {
  id: string
  school: string
  parent_user: string
  student: string | null
  subject: string
  description: string
  status: ParentSupportStatus
  school_reply: string | null
  created_at: string
  updated_at: string
}

export interface MockParentNotificationRecord {
  id: string
  school: string
  parent_user: string
  student_id: string | null
  title: string
  message: string
  category: ParentNotificationCategory
  is_read: boolean
  created_at: string
}

export interface MockSchoolNoticeRecord {
  id: string
  school: string
  author: string
  message: string
  classroom: string | null
  student: string | null
  visible_until: string | null
  status: SchoolNoticeStatus
  rejection_reason: string | null
  created_at: string
  updated_at: string
  published_at: string | null
}

export interface MockDatabaseState {
  schoolNotices: MockSchoolNoticeRecord[]
  schools: SchoolDto[]
  /** Réglages modifiés ; le reste vient des valeurs par défaut */
  schoolSettings: Map<string, Partial<SchoolSettingsValues> & { updated_at?: string }>
  users: MockUserRecord[]
  years: AcademicYearDto[]
  sequences: SequenceDto[]
  levels: LevelDto[]
  classrooms: ClassroomDto[]
  teachers: MockTeacherRecord[]
  classroomTeachers: MockClassroomTeacherRecord[]
  subjects: MockSubjectRecord[]
  students: MockStudentRecord[]
  enrollments: MockEnrollmentRecord[]
  guardians: MockGuardianRecord[]
  studentGuardians: MockStudentGuardianRecord[]
  feeConfigs: MockFeeConfigRecord[]
  grades: MockGradeRecord[]
  payments: MockPaymentRecord[]
  paymentReceiptCounterBySchoolYear: Map<string, number>
  paymentIdempotencyRecords: Map<string, { payloadHash: string; paymentId: string }>
  salaryPayments: MockSalaryPaymentRecord[]
  salaryReceiptCounterBySchoolYear: Map<string, number>
  salaryIdempotencyRecords: Map<string, { payloadHash: string; paymentId: string }>
  documentExportJobs: Map<string, MockDocumentExportJob>
  parentSupportMessages: MockParentSupportRecord[]
  parentNotifications: MockParentNotificationRecord[]
  gradeWorkflows: MockGradeWorkflowRecord[]
  feeConfigsWithPayments: Set<string>
  lockedSubjectSequences: Set<string>
  gradeIdempotencyKeys: Map<string, string>
  sequencesWithGrades: Set<string>
  classroomsWithDependencies: Set<string>
  subjectsWithGrades: Set<string>
  studentsWithDependencies: Set<string>
  studentMatriculeCounterBySchool: Record<string, number>
  failedAttemptsByEmail: Record<string, number>
  activeRefreshUserByToken: Map<string, string>
  passwordResetTokens: Map<string, MockPasswordResetToken>
}

export const DEMO_PASSWORD = 'DemoPassword2026!'
export const DEMO_VALID_RESET_TOKEN = 'demo-reset-token-valid'

export const SCHOOL_A_ID = '11111111-1111-4111-8111-111111111101'
export const SCHOOL_B_ID = '11111111-1111-4111-8111-111111111102'

const FIRST_NAMES_M = ['Jean', 'Paul', 'Pierre', 'Emmanuel', 'Samuel', 'Patrick', 'Hervé', 'Boris']
const FIRST_NAMES_F = [
  'Marie',
  'Grace',
  'Esther',
  'Chantal',
  'Sandrine',
  'Pauline',
  'Nadège',
  'Carine',
]
const LAST_NAMES = ['Nkomo', 'Mballa', 'Ngo', 'Fotso', 'Kamga', 'Tchoumi', 'Ewane', 'Fouda']

const FRENCH_SUBJECTS: ReadonlyArray<readonly [string, number]> = [
  ['Mathématiques', 3],
  ['Français', 3],
  ['Sciences', 2],
  ['Histoire-Géographie', 2],
  ['Éducation civique', 1],
]

const ENGLISH_SUBJECTS: ReadonlyArray<readonly [string, number]> = [
  ['English', 3],
  ['Reading', 2],
  ['Writing', 2],
  ['Grammar', 2],
  ['Phonics', 1],
]

export const STANDARD_SUBJECT_CATALOG: ReadonlyArray<{
  name: string
  coefficient: number
  section: LanguageSection
}> = [
  ...FRENCH_SUBJECTS.map(([name, coefficient]) => ({ name, coefficient, section: 'FR' as const })),
  ...ENGLISH_SUBJECTS.map(([name, coefficient]) => ({ name, coefficient, section: 'EN' as const })),
]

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

/** Évolution de la moyenne, de la séquence 1 à la 5, selon le profil de l'élève. */
const GRADE_TRENDS: ReadonlyArray<readonly number[]> = [
  [0, 1, 0.25, 1.75, 3], // progresse malgré un creux
  [0, -1.25, -0.5, 1, 1.75], // se reprend au deuxième trimestre
  [0, 0.5, 0.75, 0.5, 1],
  [0, 0.75, -0.75, -1.5, -0.5],
  [0, -0.5, 0.5, 0, 0.75],
]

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

  const schools: SchoolDto[] = [
    {
      id: SCHOOL_A_ID,
      name: '[DEMO] École Les Palmiers',
      city: 'Douala',
      plan: 'STANDARD',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: SCHOOL_B_ID,
      name: '[DEMO] École Horizon',
      city: 'Yaoundé',
      plan: 'PREMIUM',
      currency: 'XAF',
      timezone: 'Africa/Douala',
      is_active: true,
      created_at: now,
      updated_at: now,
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
      if (number <= (schoolId === SCHOOL_A_ID ? 6 : 1)) {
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

  // École Les Palmiers : CP1..CM2 (15 élèves chacun) + CM2 B (vide, pour création/affectation en démo)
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
      capacity: 40,
      subjects_count: 0,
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
    capacity: 40,
    subjects_count: 0,
    created_at: now,
    updated_at: now,
  })

  // École Horizon : CP1..CM2 (15 élèves chacun)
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
      capacity: 40,
      subjects_count: 0,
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
      dateJoined: now,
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
      dateJoined: now,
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
      dateJoined: now,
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
      dateJoined: now,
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
      dateJoined: now,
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
      dateJoined: now,
      assignedClassroomIds: [],
    },
  ]

  // ---- Enseignants & Affectations ----
  const teachers: MockTeacherRecord[] = []
  const classroomTeachers: MockClassroomTeacherRecord[] = []
  const subjects: MockSubjectRecord[] = []
  const subjectsWithGrades = new Set<string>()
  let teacherCounter = 1
  let ctCounter = 1
  let subjectCounter = 1

  const schoolAClassrooms = classrooms.filter((c) => c.school === SCHOOL_A_ID && c.name !== 'CM2 B')
  const pairsA: ReadonlyArray<{ classes: string[]; frUserId: string | null; slug: string }> = [
    { classes: ['CP1', 'CP2'], frUserId: users[2]!.id, slug: 'cp1' },
    { classes: ['CE1', 'CE2'], frUserId: null, slug: 'ce1' },
    { classes: ['CM1', 'CM2'], frUserId: null, slug: 'cm1' },
  ]

  pairsA.forEach((pair, pairIdx) => {
    const frName = pairIdx === 0 ? teacherNameA : pickName(false)
    const enName = pickName(true)

    const frTeacher: MockTeacherRecord = {
      id: deterministicUuid('99999999', teacherCounter++),
      school: SCHOOL_A_ID,
      user: pair.frUserId,
      first_name: frName.first,
      last_name: frName.last,
      email:
        pairIdx === 0
          ? 'enseignant.cp1.fr@ecole-demo-a.test'
          : `enseignant.${pair.slug}.fr@ecole-demo-a.test`,
      phone: `+237 6700001${pairIdx}1`,
      language_section: 'FR',
      is_active: true,
      monthly_salary: 145000 + pairIdx * 5000,
      created_at: now,
      updated_at: now,
    }
    const enTeacher: MockTeacherRecord = {
      id: deterministicUuid('99999999', teacherCounter++),
      school: SCHOOL_A_ID,
      user: null,
      first_name: enName.first,
      last_name: enName.last,
      email: `enseignant.${pair.slug}.en@ecole-demo-a.test`,
      phone: `+237 6700001${pairIdx}2`,
      language_section: 'EN',
      is_active: true,
      monthly_salary: 145000 + pairIdx * 5000,
      created_at: now,
      updated_at: now,
    }
    teachers.push(frTeacher, enTeacher)

    for (const className of pair.classes) {
      const classroom = schoolAClassrooms.find((c) => c.name === className)
      if (!classroom) continue
      classroomTeachers.push(
        {
          id: deterministicUuid('aaaaaaaa', ctCounter++),
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: frTeacher.id,
          section: 'FR',
        },
        {
          id: deterministicUuid('aaaaaaaa', ctCounter++),
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: enTeacher.id,
          section: 'EN',
        },
      )

      for (const [subjName, coefficient] of FRENCH_SUBJECTS) {
        const subjectId = deterministicUuid('bbbbbbbb', subjectCounter++)
        subjects.push({
          id: subjectId,
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: frTeacher.id,
          name: subjName,
          coefficient,
          created_at: now,
          updated_at: now,
        })
        if (classroom.name === 'CP1' && subjName === 'Mathématiques') {
          subjectsWithGrades.add(subjectId)
        }
      }
      for (const [subjName, coefficient] of ENGLISH_SUBJECTS) {
        subjects.push({
          id: deterministicUuid('bbbbbbbb', subjectCounter++),
          school: SCHOOL_A_ID,
          classroom: classroom.id,
          teacher: enTeacher.id,
          name: subjName,
          coefficient,
          created_at: now,
          updated_at: now,
        })
      }
    }
  })

  // Enseignants disponibles (non encore affectés) pour École A (utile pour CM2 B et tests)
  teachers.push(
    {
      id: deterministicUuid('99999999', teacherCounter++),
      school: SCHOOL_A_ID,
      user: null,
      first_name: 'Solange',
      last_name: 'Atangana',
      email: 'solange.atangana@ecole-demo-a.test',
      phone: '+237 670000191',
      language_section: 'FR',
      is_active: true,
      monthly_salary: 140000,
      created_at: now,
      updated_at: now,
    },
    {
      id: deterministicUuid('99999999', teacherCounter++),
      school: SCHOOL_A_ID,
      user: null,
      first_name: 'Daniel',
      last_name: 'Tchatchoua',
      email: 'daniel.tchatchoua@ecole-demo-a.test',
      phone: '+237 670000192',
      language_section: 'EN',
      is_active: true,
      monthly_salary: 140000,
      created_at: now,
      updated_at: now,
    },
  )

  // Enseignants pour École Horizon (School B)
  const schoolBClassrooms = classrooms.filter((c) => c.school === SCHOOL_B_ID)
  const frTeacherB: MockTeacherRecord = {
    id: deterministicUuid('99999999', teacherCounter++),
    school: SCHOOL_B_ID,
    user: null,
    first_name: 'Hélène',
    last_name: 'Bikim',
    email: 'enseignant.fr@ecole-demo-b.test',
    phone: '+237 670000201',
    language_section: 'FR',
    is_active: true,
    monthly_salary: 155000,
    created_at: now,
    updated_at: now,
  }
  const enTeacherB: MockTeacherRecord = {
    id: deterministicUuid('99999999', teacherCounter++),
    school: SCHOOL_B_ID,
    user: null,
    first_name: 'Francis',
    last_name: 'Ndi',
    email: 'enseignant.en@ecole-demo-b.test',
    phone: '+237 670000202',
    language_section: 'EN',
    is_active: true,
    monthly_salary: 155000,
    created_at: now,
    updated_at: now,
  }
  teachers.push(frTeacherB, enTeacherB)

  for (const classroom of schoolBClassrooms) {
    classroomTeachers.push(
      {
        id: deterministicUuid('aaaaaaaa', ctCounter++),
        school: SCHOOL_B_ID,
        classroom: classroom.id,
        teacher: frTeacherB.id,
        section: 'FR',
      },
      {
        id: deterministicUuid('aaaaaaaa', ctCounter++),
        school: SCHOOL_B_ID,
        classroom: classroom.id,
        teacher: enTeacherB.id,
        section: 'EN',
      },
    )
    for (const [subjName, coefficient] of FRENCH_SUBJECTS.slice(0, 2)) {
      subjects.push({
        id: deterministicUuid('bbbbbbbb', subjectCounter++),
        school: SCHOOL_B_ID,
        classroom: classroom.id,
        teacher: frTeacherB.id,
        name: subjName,
        coefficient,
        created_at: now,
        updated_at: now,
      })
    }
  }

  // ---- Élèves, Inscriptions et Tuteurs ----
  const students: MockStudentRecord[] = []
  const enrollments: MockEnrollmentRecord[] = []
  const guardians: MockGuardianRecord[] = []
  const studentGuardians: MockStudentGuardianRecord[] = []
  const studentsWithDependencies = new Set<string>()
  const studentMatriculeCounterBySchool: Record<string, number> = {
    [SCHOOL_A_ID]: 0,
    [SCHOOL_B_ID]: 0,
  }

  let studentSeq = 1
  let enrollmentSeq = 1
  let guardianSeq = 1
  let sgSeq = 1

  const seedStudentsForSchool = (
    schoolId: string,
    schoolCode: 'A' | 'B',
    targetClassrooms: ClassroomDto[],
  ) => {
    let counter = 0
    const createdStudents: MockStudentRecord[] = []
    for (const classroom of targetClassrooms) {
      const levelOrder = levels.find((l) => l.id === classroom.level)?.order ?? 1
      for (let i = 0; i < 15; i += 1) {
        counter += 1
        const gender: StudentGender = rng() < 0.5 ? 'M' : 'F'
        const name = pickName(gender === 'M')
        const age = 5 + levelOrder
        const birthYear = 2025 - age
        const birthMonth = String(Math.floor(rng() * 12) + 1).padStart(2, '0')
        const birthDay = String(Math.floor(rng() * 28) + 1).padStart(2, '0')
        const student: MockStudentRecord = {
          id: deterministicUuid('88888888', studentSeq++),
          school: schoolId,
          matricule: `DEMO-${schoolCode}-${String(counter).padStart(4, '0')}`,
          first_name: name.first,
          last_name: name.last,
          birth_date: `${birthYear}-${birthMonth}-${birthDay}`,
          gender,
          photo_url: null,
          created_at: now,
          updated_at: now,
        }
        students.push(student)
        createdStudents.push(student)
        enrollments.push({
          id: deterministicUuid('77777777', enrollmentSeq++),
          school: schoolId,
          student: student.id,
          classroom: classroom.id,
          academic_year: classroom.academic_year,
        })
        if (i === 0 && classroom.name === 'CP1') {
          studentsWithDependencies.add(student.id)
        }
      }
    }
    studentMatriculeCounterBySchool[schoolId] = counter

    // Tuteurs liés (dont parent@ecole-demo-a.test pour les 2 premiers élèves de l'école A)
    let cursor = 0
    for (let gIdx = 0; gIdx < 12 && cursor < createdStudents.length; gIdx += 1) {
      const isPrimaryDemoParent = schoolId === SCHOOL_A_ID && gIdx === 0
      const gMale = isPrimaryDemoParent ? true : rng() < 0.5
      const gName = isPrimaryDemoParent ? parentNameA : pickName(gMale)
      const phoneOffset = (schoolCode === 'A' ? 67100000 : 69100000) + gIdx + 1
      const guardian: MockGuardianRecord = {
        id: deterministicUuid('66666666', guardianSeq++),
        school: schoolId,
        user: isPrimaryDemoParent ? users[4]!.id : null,
        first_name: gName.first,
        last_name: gName.last,
        phone: `+237 6${String(phoneOffset).slice(-8).padStart(8, '0')}`,
        email: isPrimaryDemoParent
          ? 'parent@ecole-demo-a.test'
          : `tuteur${gIdx + 1}@ecole-demo-${schoolCode.toLowerCase()}.test`,
      }
      guardians.push(guardian)

      const siblingsCount = isPrimaryDemoParent ? 2 : (gIdx % 3) + 1
      for (let k = 0; k < siblingsCount && cursor < createdStudents.length; k += 1) {
        const student = createdStudents[cursor++]!
        studentGuardians.push({
          id: deterministicUuid('cccccccc', sgSeq++),
          school: schoolId,
          student: student.id,
          guardian: guardian.id,
          relationship: gMale ? 'FATHER' : 'MOTHER',
        })
      }
    }

    // S'assure que chaque élève restant a au moins un tuteur par défaut
    const linkedStudentIds = new Set(
      studentGuardians.filter((sg) => sg.school === schoolId).map((sg) => sg.student),
    )
    const fallbackGuardian = guardians.find((g) => g.school === schoolId && !g.user)
    if (fallbackGuardian) {
      for (const student of createdStudents) {
        if (!linkedStudentIds.has(student.id)) {
          studentGuardians.push({
            id: deterministicUuid('cccccccc', sgSeq++),
            school: schoolId,
            student: student.id,
            guardian: fallbackGuardian.id,
            relationship: 'TUTOR',
          })
        }
      }
    }
  }

  seedStudentsForSchool(SCHOOL_A_ID, 'A', schoolAClassrooms)
  seedStudentsForSchool(SCHOOL_B_ID, 'B', schoolBClassrooms)

  // ---- Configurations de pension (F3) ----
  const feeConfigs: MockFeeConfigRecord[] = []
  let feeConfigSeq = 1
  let feeInstSeq = 1

  const presetFeeClassesA = ['CP1', 'CP2', 'CE1', 'CE2']
  presetFeeClassesA.forEach((clsName, idx) => {
    const classroom = schoolAClassrooms.find((c) => c.name === clsName)
    if (!classroom) return
    const total = idx < 2 ? 145000 : 160000
    const first = 50000
    const second = idx < 2 ? 55000 : 60000
    const third = total - first - second
    feeConfigs.push({
      id: deterministicUuid('f0000000', feeConfigSeq++),
      school: SCHOOL_A_ID,
      academic_year: classroom.academic_year,
      classroom: classroom.id,
      total_amount: total,
      installments: [
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 1,
          label: 'Inscription',
          amount: first,
          due_date: '2025-09-15',
        },
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 2,
          label: 'Tranche 1',
          amount: second,
          due_date: '2025-11-15',
        },
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 3,
          label: 'Tranche 2',
          amount: third,
          due_date: '2026-02-15',
        },
      ],
      created_at: now,
      updated_at: now,
    })
  })

  const cp1SchoolB = schoolBClassrooms.find((c) => c.name === 'CP1')
  if (cp1SchoolB) {
    feeConfigs.push({
      id: deterministicUuid('f0000000', feeConfigSeq++),
      school: SCHOOL_B_ID,
      academic_year: cp1SchoolB.academic_year,
      classroom: cp1SchoolB.id,
      total_amount: 175000,
      installments: [
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 1,
          label: 'Inscription',
          amount: 75000,
          due_date: '2025-09-15',
        },
        {
          id: deterministicUuid('f1000000', feeInstSeq++),
          order: 2,
          label: 'Tranche 1',
          amount: 100000,
          due_date: '2025-12-10',
        },
      ],
      created_at: now,
      updated_at: now,
    })
  }

  // ---- Notes initiales (F3) ----
  const grades: MockGradeRecord[] = []
  let gradeSeq = 1
  const roundQuarter = (v: number) => Math.max(0, Math.min(20, Math.round(v * 4) / 4))

  const seqsA = sequences
    .filter((s) => s.school === SCHOOL_A_ID && s.academic_year === yearAId)
    .sort((a, b) => a.number - b.number)
  // Séquences 1 à 5 entièrement saisies, séquence 6 en cours
  const completedSeqsA = seqsA.filter((s) => s.number <= 5)
  const seqA6 = seqsA.find((s) => s.number === 6)

  // Niveau propre à chaque élève et à chaque classe, pour des résultats variés
  const STUDENT_LEVELS = [0, 0, -2.5, 1.5, -4.5, 2.5, -1, 3.5, -3, 0.75, 1, -3.5, 2, 4.5, -1.5]
  const CLASS_LEVELS: Record<string, number> = { CP2: 0.5, CE1: -1, CE2: 0.75, CM1: -0.5, CM2: 1.25 }

  for (const classroom of schoolAClassrooms) {
    const classEnrollments = enrollments.filter(
      (e) => e.classroom === classroom.id && e.academic_year === yearAId,
    )
    const classSubjects = subjects.filter((s) => s.classroom === classroom.id)
    classSubjects.forEach((subj, subjIdx) => {
      classEnrollments.forEach((enr, stuIdx) => {
        const level =
          STUDENT_LEVELS[stuIdx % STUDENT_LEVELS.length]! + (CLASS_LEVELS[classroom.name] ?? 0)
        const base =
          level + 10 + ((stuIdx * 3 + subjIdx * 2) % 9) * 0.75 + (rng() * 2 - 1)
        const trend = GRADE_TRENDS[stuIdx % GRADE_TRENDS.length]!
        for (const seq of completedSeqsA) {
          // Première séquence = niveau de départ, puis tendance propre à l'élève et écart par matière
          const drift =
            seq.number === 1
              ? 0
              : trend[seq.number - 1]! + (((subjIdx * 5 + stuIdx * 3 + seq.number * 7) % 5) - 2) * 0.25
          grades.push({
            id: deterministicUuid('e0000000', gradeSeq++),
            school: SCHOOL_A_ID,
            student: enr.student,
            subject: subj.id,
            sequence: seq.id,
            value: roundQuarter(base + drift),
            entered_by: users[2]!.id,
            updated_at: `${seq.end_date}T10:00:00Z`,
          })
        }
        subjectsWithGrades.add(subj.id)
        // Séquence 6 : saisie partielle uniquement sur CP1 / Mathématiques pour tester les statuts
        if (seqA6 && classroom.name === 'CP1' && subj.name === 'Mathématiques' && stuIdx < 8) {
          grades.push({
            id: deterministicUuid('e0000000', gradeSeq++),
            school: SCHOOL_A_ID,
            student: enr.student,
            subject: subj.id,
            sequence: seqA6.id,
            value: roundQuarter(base + 0.75),
            entered_by: users[2]!.id,
            updated_at: '2026-06-02T10:00:00Z',
          })
        }
      })
    })
  }

  const seqB1 = sequences.find((s) => s.school === SCHOOL_B_ID && s.number === 1)
  if (seqB1 && cp1SchoolB) {
    const classEnrollmentsB = enrollments.filter((e) => e.classroom === cp1SchoolB.id)
    const classSubjectsB = subjects.filter((s) => s.classroom === cp1SchoolB.id)
    classSubjectsB.forEach((subj, subjIdx) => {
      classEnrollmentsB.forEach((enr, stuIdx) => {
        grades.push({
          id: deterministicUuid('e0000000', gradeSeq++),
          school: SCHOOL_B_ID,
          student: enr.student,
          subject: subj.id,
          sequence: seqB1.id,
          value: roundQuarter(11 + ((stuIdx + subjIdx) % 7)),
          entered_by: users[5]!.id,
          updated_at: '2025-10-20T10:00:00Z',
        })
      })
    })
  }

  const passwordResetTokens = new Map<string, MockPasswordResetToken>([
    [
      DEMO_VALID_RESET_TOKEN,
      {
        userId: users[1]!.id,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      },
    ],
  ])

  // ---- Paiements initiaux (F4) — uniquement sur CP1 (écoles A et B) ----
  const payments: MockPaymentRecord[] = []
  const feeConfigsWithPayments = new Set<string>()
  const paymentReceiptCounterBySchoolYear = new Map<string, number>()
  const paymentIdempotencyRecords = new Map<string, { payloadHash: string; paymentId: string }>()
  let paySeq = 1
  const nextPayId = () => deterministicUuid('d0000000', paySeq++)

  const nextSeedReceipt = (schoolId: string, yearNumber: number) => {
    const key = `${schoolId}:${yearNumber}`
    const current = (paymentReceiptCounterBySchoolYear.get(key) ?? 0) + 1
    paymentReceiptCounterBySchoolYear.set(key, current)
    return `EDU-${yearNumber}-${String(current).padStart(6, '0')}`
  }

  const todayIso = new Date().toISOString()
  const currentYearNumber = Number(todayIso.slice(0, 4)) || 2026
  const cp1SchoolA = schoolAClassrooms.find((c) => c.name === 'CP1')
  const cp1ConfigA = cp1SchoolA ? feeConfigs.find((fc) => fc.classroom === cp1SchoolA.id) : undefined
  if (cp1SchoolA && cp1ConfigA) {
    feeConfigsWithPayments.add(cp1ConfigA.id)
    const cp1StudentIds = enrollments
      .filter((e) => e.classroom === cp1SchoolA.id && e.academic_year === yearAId)
      .map((e) => e.student)

    const inst1 = cp1ConfigA.installments[0]!
    const inst2 = cp1ConfigA.installments[1]!
    const inst3 = cp1ConfigA.installments[2]!
    const cashierName = `${users[3]!.first_name} ${users[3]!.last_name}`.trim()

    // Élève 1 (enfant du parent démo) : 2 tranches payées + paiement partiel aujourd'hui
    if (cp1StudentIds[0]) {
      payments.push(
        {
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: cp1SchoolA.id,
          student: cp1StudentIds[0],
          installment: inst1.id,
          amount: inst1.amount,
          payment_method: 'CASH',
          note: 'Inscription réglée',
          status: 'VALID',
          paid_at: '2025-09-10T09:30:00Z',
          recorded_by_name: cashierName,
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        },
        {
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: cp1SchoolA.id,
          student: cp1StudentIds[0],
          installment: inst2.id,
          amount: inst2.amount,
          payment_method: 'MOBILE_MONEY',
          note: 'Tranche 1 soldée',
          status: 'VALID',
          paid_at: '2025-11-12T11:15:00Z',
          recorded_by_name: cashierName,
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        },
        {
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: cp1SchoolA.id,
          student: cp1StudentIds[0],
          installment: inst3.id,
          amount: 20000,
          payment_method: 'CASH',
          note: 'Acompte sur la dernière tranche',
          status: 'VALID',
          paid_at: todayIso,
          recorded_by_name: cashierName,
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        },
      )
    }

    // Élève 2 (enfant du parent démo) : tout payé + 1 écriture annulée tracée
    if (cp1StudentIds[1]) {
      payments.push(
        {
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: cp1SchoolA.id,
          student: cp1StudentIds[1],
          installment: inst1.id,
          amount: inst1.amount,
          payment_method: 'BANK_TRANSFER',
          note: 'Inscription',
          status: 'VALID',
          paid_at: '2025-09-11T08:45:00Z',
          recorded_by_name: cashierName,
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        },
        {
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: cp1SchoolA.id,
          student: cp1StudentIds[1],
          installment: inst2.id,
          amount: inst2.amount,
          payment_method: 'CASH',
          note: 'Tranche 1',
          status: 'VALID',
          paid_at: '2025-11-10T10:00:00Z',
          recorded_by_name: cashierName,
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        },
        {
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: cp1SchoolA.id,
          student: cp1StudentIds[1],
          installment: inst3.id,
          amount: 15000,
          payment_method: 'CASH',
          note: 'Erreur de classe saisie',
          status: 'CANCELLED',
          paid_at: '2026-01-14T14:20:00Z',
          recorded_by_name: cashierName,
          cancelled_at: '2026-01-14T14:35:00Z',
          cancelled_by_name: `${users[1]!.first_name} ${users[1]!.last_name}`.trim(),
          cancellation_reason: 'Erreur de saisie caisse corrigée',
        },
        {
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: cp1SchoolA.id,
          student: cp1StudentIds[1],
          installment: inst3.id,
          amount: inst3.amount,
          payment_method: 'CASH',
          note: 'Solde Tranche 2',
          status: 'VALID',
          paid_at: todayIso,
          recorded_by_name: cashierName,
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        },
      )
    }

    // Élève 3 : uniquement inscription payée (tranches restantes en retard)
    if (cp1StudentIds[2]) {
      payments.push({
        id: nextPayId(),
        receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
        school: SCHOOL_A_ID,
        academic_year: yearAId,
        classroom: cp1SchoolA.id,
        student: cp1StudentIds[2],
        installment: inst1.id,
        amount: inst1.amount,
        payment_method: 'CASH',
        note: 'Inscription',
        status: 'VALID',
        paid_at: '2025-09-14T10:10:00Z',
        recorded_by_name: cashierName,
        cancelled_at: null,
        cancelled_by_name: null,
        cancellation_reason: null,
      })
    }
  }

  // Autres familles : versements étalés sur l'année, du dossier soldé au retard complet
  const seedYearPayments = (className: string, classIdx: number, skippedStudents: number) => {
    const classroom = schoolAClassrooms.find((c) => c.name === className)
    const config = feeConfigs.find((fc) => fc.classroom === classroom?.id)
    if (!classroom || !config) return
    feeConfigsWithPayments.add(config.id)
    const studentIds = enrollments
      .filter((e) => e.classroom === classroom.id && e.academic_year === yearAId)
      .map((e) => e.student)
    // Mois possibles de versement de chaque tranche
    const MONTHS = [
      ['2025-09', '2025-09', '2025-10'],
      ['2025-11', '2025-12', '2026-01'],
      ['2026-02', '2026-03', '2026-04', '2026-05'],
    ]
    studentIds.slice(skippedStudents).forEach((student, i) => {
      const profile = (i * 7 + classIdx * 3) % 10
      const paidInstallments = profile < 4 ? 3 : profile < 7 ? 2 : profile < 9 ? 1 : 0
      config.installments.slice(0, paidInstallments).forEach((installment, order) => {
        const months = MONTHS[order]!
        const day = String(3 + ((i * 5 + classIdx) % 24)).padStart(2, '0')
        const paidAt = `${months[(i + classIdx) % months.length]}-${day}T09:00:00Z`
        if (paidAt >= todayIso) return
        payments.push({
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, Number(paidAt.slice(0, 4))),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: classroom.id,
          student,
          installment: installment.id,
          amount: installment.amount,
          payment_method: 'CASH',
          note: '',
          status: 'VALID',
          paid_at: paidAt,
          recorded_by_name: `${users[3]!.first_name} ${users[3]!.last_name}`.trim(),
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        })
      })
    })
  }
  presetFeeClassesA.forEach((name, idx) => seedYearPayments(name, idx, name === 'CP1' ? 3 : 0))

  const cp1ConfigB = cp1SchoolB ? feeConfigs.find((fc) => fc.classroom === cp1SchoolB.id) : undefined
  if (cp1SchoolB && cp1ConfigB) {
    feeConfigsWithPayments.add(cp1ConfigB.id)
    const cp1StudentB = enrollments.find((e) => e.classroom === cp1SchoolB.id)?.student
    if (cp1StudentB && cp1ConfigB.installments[0]) {
      payments.push({
        id: nextPayId(),
        receipt_number: nextSeedReceipt(SCHOOL_B_ID, currentYearNumber),
        school: SCHOOL_B_ID,
        academic_year: yearBId,
        classroom: cp1SchoolB.id,
        student: cp1StudentB,
        installment: cp1ConfigB.installments[0].id,
        amount: cp1ConfigB.installments[0].amount,
        payment_method: 'CASH',
        note: 'Inscription École B',
        status: 'VALID',
        paid_at: todayIso,
        recorded_by_name: `${users[5]!.first_name} ${users[5]!.last_name}`.trim(),
        cancelled_at: null,
        cancelled_by_name: null,
        cancellation_reason: null,
      })
    }
  }

  // ---- Workflow initial des notes (F4) ----
  const gradeWorkflows: MockGradeWorkflowRecord[] = []
  const lockedSubjectSequences = new Set<string>()
  const lockClassroomSequence = (classroomId: string, sequenceId: string) => {
    subjects
      .filter((s) => s.classroom === classroomId)
      .forEach((s) => lockedSubjectSequences.add(`${s.id}:${sequenceId}`))
  }

  const adminNameA = `${users[1]!.first_name} ${users[1]!.last_name}`.trim()
  const wfTeacherNameA = `${users[2]!.first_name} ${users[2]!.last_name}`.trim()

  // Séquences 1 à 4 publiées partout ; la 5 est publiée en CP1 et à divers stades ailleurs
  const SEQ5_STATUS: Record<string, 'OPEN' | 'RETURNED' | 'SUBMITTED' | 'VALIDATED'> = {
    CP2: 'OPEN',
    CE1: 'SUBMITTED',
    CE2: 'RETURNED',
    CM1: 'VALIDATED',
  }
  let wfHistorySeq = 1
  for (const classroom of schoolAClassrooms) {
    for (const seq of completedSeqsA) {
      const stage = (seq.number === 5 && SEQ5_STATUS[classroom.name]) || 'PUBLISHED'
      if (stage === 'OPEN') continue

      const validated = stage === 'VALIDATED' || stage === 'PUBLISHED'
      const published = stage === 'PUBLISHED'
      const returned = stage === 'RETURNED'
      const teacherName = ['CP1', 'CP2'].includes(classroom.name)
        ? wfTeacherNameA
        : `Équipe ${classroom.name}`
      const dayAfterEnd = (days: number, time: string) => {
        const day = new Date(`${seq.end_date}T00:00:00Z`)
        day.setUTCDate(day.getUTCDate() + days)
        return `${day.toISOString().slice(0, 10)}T${time}Z`
      }
      const submittedAt = dayAfterEnd(1, '10:00:00')
      const reviewedAt = dayAfterEnd(2, '09:00:00')
      const publishedAt = dayAfterEnd(3, '08:30:00')
      const returnComment = 'Vérifier les notes de Français avant nouvelle soumission.'
      const step = (
        action: GradeWorkflowHistoryAction,
        from_status: GradeWorkflowStatus,
        to_status: GradeWorkflowStatus,
        actor_name: string,
        created_at: string,
        comment: string | null = null,
      ) => ({
        id: deterministicUuid('a1000000', wfHistorySeq++),
        action,
        from_status,
        to_status,
        actor_name,
        comment,
        created_at,
      })

      if (!returned) lockClassroomSequence(classroom.id, seq.id)
      gradeWorkflows.push({
        classroom: classroom.id,
        sequence: seq.id,
        school: SCHOOL_A_ID,
        status: stage === 'RETURNED' ? 'OPEN' : stage,
        last_return_comment: returned ? returnComment : null,
        submitted_by_name: teacherName,
        submitted_at: submittedAt,
        validated_by_name: validated ? adminNameA : null,
        validated_at: validated ? reviewedAt : null,
        published_by_name: published ? adminNameA : null,
        published_at: published ? publishedAt : null,
        history: [
          step('SUBMITTED', 'OPEN', 'SUBMITTED', teacherName, submittedAt),
          ...(returned
            ? [step('RETURNED', 'SUBMITTED', 'OPEN', adminNameA, reviewedAt, returnComment)]
            : []),
          ...(validated
            ? [step('VALIDATED', 'SUBMITTED', 'VALIDATED', adminNameA, reviewedAt)]
            : []),
          ...(published
            ? [
                step(
                  'PUBLISHED',
                  'VALIDATED',
                  'PUBLISHED',
                  adminNameA,
                  publishedAt,
                  `Publication officielle des résultats de Séquence ${seq.number}`,
                ),
              ]
            : []),
        ],
      })
    }
  }

  const currentMonth = todayIso.slice(0, 7)
  const salaryReceiptCounterBySchoolYear = new Map<string, number>()
  const salaryIdempotencyRecords = new Map<string, { payloadHash: string; paymentId: string }>()
  const salaryPayments: MockSalaryPaymentRecord[] = []
  const firstFrTeacherA = teachers.find((t) => t.school === SCHOOL_A_ID)
  if (firstFrTeacherA) {
    salaryReceiptCounterBySchoolYear.set(`${SCHOOL_A_ID}:${currentYearNumber}`, 1)
    salaryPayments.push({
      id: deterministicUuid('b1000000', 1),
      reference: `SAL-${currentYearNumber}-000001`,
      school: SCHOOL_A_ID,
      teacher: firstFrTeacherA.id,
      month: currentMonth,
      amount: firstFrTeacherA.monthly_salary ?? 145000,
      payment_method: 'BANK_TRANSFER',
      note: `Salaire ${currentMonth}`,
      status: 'PAID',
      paid_at: todayIso,
      recorded_by_name: `${users[3]!.first_name} ${users[3]!.last_name}`.trim(),
    })
  }

  // Salaires de l'année pour trois enseignants
  const paidTeachersA = teachers.filter((t) => t.school === SCHOOL_A_ID).slice(0, 3)
  const salaryMonths = ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01']
    .concat(['2026-02', '2026-03', '2026-04', '2026-05', '2026-06'])
    .filter((month) => month < currentMonth)
  for (const month of salaryMonths) {
    for (const teacher of paidTeachersA) {
      const key = `${SCHOOL_A_ID}:${month.slice(0, 4)}`
      const number = (salaryReceiptCounterBySchoolYear.get(key) ?? 0) + 1
      salaryReceiptCounterBySchoolYear.set(key, number)
      salaryPayments.push({
        id: deterministicUuid('b1000000', salaryPayments.length + 1),
        reference: `SAL-${month.slice(0, 4)}-${String(number).padStart(6, '0')}`,
        school: SCHOOL_A_ID,
        teacher: teacher.id,
        month,
        amount: teacher.monthly_salary ?? 145000,
        payment_method: 'BANK_TRANSFER',
        note: `Salaire ${month}`,
        status: 'PAID',
        paid_at: `${month}-28T10:00:00Z`,
        recorded_by_name: `${users[3]!.first_name} ${users[3]!.last_name}`.trim(),
      })
    }
  }

  const cp1ChildrenIds = cp1SchoolA
    ? enrollments
        .filter((e) => e.classroom === cp1SchoolA.id && e.academic_year === yearAId)
        .map((e) => e.student)
    : []

  const parentSupportMessages: MockParentSupportRecord[] = [
    {
      id: deterministicUuid('b2000000', 1),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student: cp1ChildrenIds[0] ?? null,
      subject: 'Attestation de scolarité',
      description: 'Bonjour, pourriez-vous confirmer la date limite de la deuxième tranche ?',
      status: 'RESOLVED',
      school_reply: 'La deuxième tranche est attendue pour le 15 février.',
      created_at: '2026-01-10T09:00:00Z',
      updated_at: '2026-01-11T11:30:00Z',
    },
  ]

  const parentNotifications: MockParentNotificationRecord[] = [
    {
      id: deterministicUuid('b3000000', 1),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student_id: cp1ChildrenIds[0] ?? null,
      title: 'Notes de la Séquence 5 publiées',
      message: 'Les notes et le classement de la Séquence 5 (CP1) sont disponibles dans Résultats.',
      category: 'GRADES',
      is_read: false,
      created_at: '2026-05-11T09:00:00Z',
    },
    {
      id: deterministicUuid('b3000000', 2),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student_id: cp1ChildrenIds[0] ?? null,
      title: 'Échéance Tranche 2',
      message: 'Un versement partiel reste attendu pour solder la Tranche 2.',
      category: 'PAYMENT',
      is_read: false,
      created_at: todayIso,
    },
    {
      id: deterministicUuid('b3000000', 3),
      school: SCHOOL_A_ID,
      parent_user: users[4]!.id,
      student_id: cp1ChildrenIds[1] ?? null,
      title: 'Réunion de rentrée',
      message: 'La rencontre parents-enseignants s’est tenue avec succès.',
      category: 'GENERAL',
      is_read: true,
      created_at: '2025-09-20T08:00:00Z',
    },
  ]

  // ---- Mots aux parents : deux publiés, deux à valider, un refusé ----
  const demoClassroom = classrooms.find((c) => c.school === SCHOOL_A_ID && c.name === 'CP1')!.id
  const demoGuardian = guardians.find((g) => g.user === users[4]!.id)
  const demoChild =
    enrollments.find(
      (e) =>
        e.classroom === demoClassroom &&
        studentGuardians.some((sg) => sg.guardian === demoGuardian?.id && sg.student === e.student),
    )?.student ?? null
  const makeNotice = (
    n: number,
    author: number,
    date: string,
    message: string,
    rest: Partial<MockSchoolNoticeRecord>,
  ): MockSchoolNoticeRecord => ({
    id: deterministicUuid('b4000000', n),
    school: SCHOOL_A_ID,
    author: users[author]!.id,
    message,
    classroom: demoClassroom,
    student: null,
    visible_until: null,
    status: 'PENDING',
    rejection_reason: null,
    created_at: date,
    updated_at: date,
    published_at: rest.status === 'PUBLISHED' ? date : null,
    ...rest,
  })
  const schoolNotices = [
    makeNotice(
      1,
      1,
      '2026-06-01T08:00:00Z',
      'La remise des bulletins aura lieu le dernier vendredi du mois, de 14 h à 17 h.',
      { classroom: null, status: 'PUBLISHED' },
    ),
    makeNotice(
      2,
      2,
      '2026-06-05T08:00:00Z',
      'Sortie au jardin botanique : prévoir une casquette et une gourde.',
      { status: 'PUBLISHED' },
    ),
    makeNotice(
      3,
      2,
      '2026-06-08T10:30:00Z',
      'Un nouveau livre de lecture est à acheter avant lundi : « Le petit lecteur », CP.',
      {},
    ),
    makeNotice(
      4,
      2,
      '2026-06-09T12:15:00Z',
      'Votre enfant est venu ce matin sans son livre et sans avoir fait son devoir.',
      { student: demoChild },
    ),
    makeNotice(5, 2, '2026-06-03T09:00:00Z', 'Apportez de l’argent pour la fête.', {
      status: 'REJECTED',
      rejection_reason: 'Précisez le montant et la date.',
    }),
  ]

  return {
    schools,
    schoolNotices,
    schoolSettings: new Map([
      [
        SCHOOL_A_ID,
        {
          address: 'Rue des Écoles, Bonamoussadi',
          phone: '+237 670000001',
          email: 'contact@ecole-demo-a.test',
          head_name: 'Paul Mbarga',
        },
      ],
    ]),
    users,
    years,
    sequences,
    levels,
    classrooms,
    teachers,
    classroomTeachers,
    subjects,
    students,
    enrollments,
    guardians,
    studentGuardians,
    feeConfigs,
    grades,
    payments,
    paymentReceiptCounterBySchoolYear,
    paymentIdempotencyRecords,
    salaryPayments,
    salaryReceiptCounterBySchoolYear,
    salaryIdempotencyRecords,
    documentExportJobs: new Map<string, MockDocumentExportJob>(),
    parentSupportMessages,
    parentNotifications,
    gradeWorkflows,
    feeConfigsWithPayments,
    lockedSubjectSequences,
    gradeIdempotencyKeys: new Map<string, string>(),
    sequencesWithGrades,
    classroomsWithDependencies,
    subjectsWithGrades,
    studentsWithDependencies,
    studentMatriculeCounterBySchool,
    failedAttemptsByEmail: {},
    activeRefreshUserByToken: new Map<string, string>(),
    passwordResetTokens,
  }
}
