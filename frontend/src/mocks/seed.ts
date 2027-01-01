import { seedPastYear } from './seed/pastYear'
import {
  mulberry32,
  FIRST_NAMES_M,
  FIRST_NAMES_F,
  LAST_NAMES,
  SCHOOL_A_ID,
  DEMO_VALID_RESET_TOKEN,
} from './seed/constants'
import type { MockDatabaseState, MockPasswordResetToken, MockDocumentExportJob } from './seed/types'
import { seedDocumentTemplates } from './seed/documentTemplates'
import { seedHonorRolls } from './seed/honorRolls'
import { emptyTimetable, seedTimetable } from './seed/timetable'
import { seedSchoolImages } from './seed/schoolImages'
import { seedSchools } from './seed/schools'
import { seedStructure } from './seed/structure'
import { seedUsers } from './seed/users'
import { seedTeachers } from './seed/teachers'
import { seedStudents } from './seed/students'
import { seedAlertDevices } from './seed/alerts'
import { seedFees } from './seed/fees'
import { seedGrades } from './seed/grades'
import { seedPayments } from './seed/payments'
import { seedYearPayments } from './seed/yearPayments'
import { seedWorkflows } from './seed/workflows'
import { seedSalaries } from './seed/salaries'
import { seedParentMessages } from './seed/parentMessages'
import { seedNotices } from './seed/notices'
import { seedParentSchools } from './seed/parentSchools'
import { seedParentTeacher } from './seed/parentTeacher'
import { seedSeveralRoles } from './seed/severalRoles'
import { seedTeacherSchools } from './seed/teacherSchools'
import { EMPTY_PUBLISHER, seedConsents } from './seed/legal'
import { seedNewSchools } from './seed/newSchools'
import { seedLicences } from './seed/licences'

export function createInitialMockDb(): MockDatabaseState {
  const rng = mulberry32(20252026)
  const pickName = (male: boolean) => {
    const firstList = male ? FIRST_NAMES_M : FIRST_NAMES_F
    const first = firstList[Math.floor(rng() * firstList.length)] ?? firstList[0]!
    const last = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)] ?? LAST_NAMES[0]!
    return { first, last }
  }

  const now = '2025-08-15T09:00:00Z'
  const { yearAId, yearBId, schools, years } = seedSchools({ now })
  const { classrooms, levels, sequences, sequencesWithGrades, classroomsWithDependencies } =
    seedStructure({ yearAId, yearBId, now })
  const { users, teacherNameA, parentNameA } = seedUsers({ pickName, classrooms, now })
  const {
    schoolAClassrooms,
    schoolBClassrooms,
    subjects,
    subjectsWithGrades,
    teachers,
    classroomTeachers,
  } = seedTeachers({ classrooms, users, teacherNameA, pickName, now })
  const {
    enrollments,
    guardians,
    studentGuardians,
    students,
    studentsWithDependencies,
    studentMatriculeCounterBySchool,
  } = seedStudents({
    levels,
    rng,
    pickName,
    now,
    parentNameA,
    users,
    schoolAClassrooms,
    schoolBClassrooms,
  })
  const { cp1SchoolB, feeConfigs, presetFeeClassesA } = seedFees({
    schoolAClassrooms,
    now,
    schoolBClassrooms,
  })
  const { completedSeqsA, grades } = seedGrades({
    sequences,
    yearAId,
    schoolAClassrooms,
    enrollments,
    subjects,
    rng,
    users,
    subjectsWithGrades,
    cp1SchoolB,
  })

  const passwordResetTokens = new Map<string, MockPasswordResetToken>([
    [
      DEMO_VALID_RESET_TOKEN,
      {
        userId: users[1]!.id,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      },
    ],
  ])
  const {
    feeConfigsWithPayments,
    todayIso,
    payments,
    nextPayId,
    nextSeedReceipt,
    currentYearNumber,
    cp1SchoolA,
    paymentReceiptCounterBySchoolYear,
    paymentIdempotencyRecords,
  } = seedPayments({ schoolAClassrooms, feeConfigs, enrollments, yearAId, users })
  seedYearPayments({
    schoolAClassrooms,
    feeConfigs,
    feeConfigsWithPayments,
    enrollments,
    yearAId,
    todayIso,
    payments,
    nextPayId,
    nextSeedReceipt,
    users,
    presetFeeClassesA,
    cp1SchoolB,
    currentYearNumber,
    yearBId,
  })
  const { gradeWorkflows, lockedSubjectSequences } = seedWorkflows({
    subjects,
    users,
    schoolAClassrooms,
    completedSeqsA,
  })
  const { salaryPayments, salaryReceiptCounterBySchoolYear, salaryIdempotencyRecords } =
    seedSalaries({ todayIso, teachers, currentYearNumber, users })
  const { supportRequests, parentNotifications } = seedParentMessages({
    cp1SchoolA,
    enrollments,
    yearAId,
    users,
    todayIso,
  })
  const { schoolNotices } = seedNotices({
    classrooms,
    guardians,
    users,
    enrollments,
    studentGuardians,
  })

  const db: MockDatabaseState = {
    schools,
    schoolNotices,
    yearPlans: [],
    vacantPosts: [],
    publisher: { ...EMPTY_PUBLISHER },
    licences: seedLicences(),
    parentConsents: new Map(),
    documentTemplates: seedDocumentTemplates(),
    timetable: emptyTimetable(),
    attendance: null,
    checkIns: null,
    payroll: null,
    badges: null,
    honorRolls: [],
    honorRollSettings: new Map(),
    classHonorMinimums: new Map(),
    schoolImages: seedSchoolImages(),
    schoolSettings: new Map([
      [
        SCHOOL_A_ID,
        {
          address: 'Rue des Écoles, Bonamoussadi',
          phone: '+237 670000001',
          email: 'contact@ecole-demo-a.test',
          head_name: 'Paul Mbarga',
          check_in_enabled: true,
          suggest_deductions: true,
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
    supportRequests,
    parentNotifications,
    alertDevices: seedAlertDevices(users[4]!.id),
    closedFindings: new Map(),
    parentLinkRequests: [],
    teacherLinkRequests: [],
    staffAccesses: [],
    staffRequests: [],
    closedAccesses: new Set<string>(),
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
  seedParentSchools(db)
  seedTeacherSchools(db)
  seedParentTeacher(db)
  seedSeveralRoles(db)
  seedTimetable(db)
  seedConsents(db)
  seedNewSchools(db)
  seedHonorRolls(db)
  seedPastYear(db)
  return db
}

export type {
  MockUserRecord,
  MockTeacherRecord,
  MockClassroomTeacherRecord,
  MockSubjectRecord,
  MockStudentRecord,
  MockEnrollmentRecord,
  MockGuardianRecord,
  MockStudentGuardianRecord,
  MockFeeInstallmentRecord,
  MockFeeConfigRecord,
  MockGradeRecord,
  MockPaymentRecord,
  MockGradeWorkflowHistoryItem,
  MockGradeWorkflowRecord,
  MockPasswordResetToken,
  MockSalaryPaymentRecord,
  MockDocumentExportJob,
  MockSupportRecord,
  MockSchoolNoticeRecord,
  MockDatabaseState,
} from './seed/types'
export type { MockStaffRequestRecord } from './seed/staffTypes'
export {
  DEMO_PASSWORD,
  DEMO_VALID_RESET_TOKEN,
  SCHOOL_A_ID,
  SCHOOL_B_ID,
  SCHOOL_C_ID,
  STANDARD_SUBJECT_CATALOG,
  DEMO_ACCOUNT_PRESETS,
  DEMO_CASHIER_PARENT,
  DEMO_DIRECTOR_TEACHER,
  DEMO_PARENT_TEACHER,
  DEMO_TEACHER_TWO_SCHOOLS,
} from './seed/constants'
export type { MockParentNotificationRecord } from './seed/alerts'
