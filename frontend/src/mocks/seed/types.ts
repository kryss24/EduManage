import type { MockVacantPost, MockYearPlan } from './yearPlans'
import type { MockAlertDevice, MockClosedFinding, MockParentNotificationRecord } from './alerts'
import type { MockAttendance } from './attendance'
import type { MockCard } from './badges'
import type { MockCheckIns } from './checkIns'
import type { MockPayroll } from './payroll'
import type { MockDocumentTemplateRecord } from './documentTemplates'
import type { MockHonorRollState } from './honorRolls'
import type { MockTimetable } from './timetable'
import type { LicenceDto } from '../../api/types/licences'
import type { PublisherDto } from '../../api/types/legal'
import type { MockConsentRecord } from '../legal'
import type {
  AcademicYearDto,
  SequenceDto,
  LevelDto,
  ClassroomDto,
} from '../../api/generated/schema'
import type { GradeWorkflowHistoryAction, GradeWorkflowStatus } from '../../api/types/grades'
import type { SupportStatus } from '../../api/types/support'
import type { PaymentMethod, PaymentRecordStatus } from '../../api/types/payments'
import type { SalaryPaymentDto } from '../../api/types/salaries'
import type { SchoolNoticeStatus } from '../../api/types/schoolNotices'
import type { SchoolSettingsValues } from '../../api/types/schoolSettings'
import type { SchoolDto } from '../../api/types/schoolsUsers'
import type { StudentGender, GuardianRelationship } from '../../api/types/students'
import type { ContractType, LanguageSection } from '../../api/types/teachersSubjects'
import type { AuthUser } from '../../types/auth'
import type {
  MockParentLinkRequestRecord,
  MockStaffAccessRecord,
  MockStaffRequestRecord,
  MockTeacherLinkRequestRecord,
} from './staffTypes'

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
  contract_type?: ContractType
  hourly_rate?: number | null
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
  own_grades?: boolean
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
  /** Barème copié à la publication : le changer ensuite ne touche plus ces résultats. */
  published_bands?: SchoolSettingsValues['appreciation_bands']
  history: MockGradeWorkflowHistoryItem[]
}

export interface MockPasswordResetToken {
  userId: string
  expiresAt: number
}

type SalaryCancellation = 'cancelled_at' | 'cancelled_by_name' | 'cancellation_reason'
export type MockSalaryPaymentRecord = Omit<
  SalaryPaymentDto,
  'teacher_name' | 'lines' | SalaryCancellation
> &
  Partial<Pick<SalaryPaymentDto, 'lines' | SalaryCancellation>>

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

export interface MockSupportRecord {
  id: string
  school: string
  parent_user: string
  student: string | null
  subject: string
  status: SupportStatus
  parent_satisfied_at: string | null
  school_satisfied_at: string | null
  messages: {
    id: string
    author: string
    from_school: boolean
    body: string
    created_at: string
  }[]
  created_at: string
  updated_at: string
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

export interface MockDatabaseState extends MockHonorRollState {
  yearPlans: MockYearPlan[]
  vacantPosts: MockVacantPost[]
  schoolNotices: MockSchoolNoticeRecord[]
  publisher: PublisherDto
  licences: LicenceDto[]
  /** Par compte ; absent : le parent ne s'est pas encore connecté. */
  parentConsents: Map<string, MockConsentRecord>
  schools: SchoolDto[]
  /** `école:type` : adresse de l'image. */
  schoolImages: Map<string, string>
  documentTemplates: MockDocumentTemplateRecord[]
  timetable: MockTimetable
  /** Créés au premier usage, voir `mocks/attendance.ts` et `mocks/checkIns.ts` */
  attendance: MockAttendance | null
  checkIns: MockCheckIns | null
  badges: Map<string, MockCard> | null
  payroll: MockPayroll | null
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
  supportRequests: MockSupportRecord[]
  parentNotifications: MockParentNotificationRecord[]
  /** Téléphones alertés, le plus récent d'abord */
  alertDevices: MockAlertDevice[]
  closedFindings: Map<string, MockClosedFinding>
  parentLinkRequests: MockParentLinkRequestRecord[]
  teacherLinkRequests: MockTeacherLinkRequestRecord[]
  staffAccesses: MockStaffAccessRecord[]
  staffRequests: MockStaffRequestRecord[]
  /** `compte:école:rôle` : l'école a coupé ce rôle. */
  closedAccesses: Set<string>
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
