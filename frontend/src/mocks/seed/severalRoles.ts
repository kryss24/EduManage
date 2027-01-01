import {
  DEMO_CASHIER_PARENT,
  DEMO_DIRECTOR_TEACHER,
  DEMO_PASSWORD,
  SCHOOL_A_ID,
  SCHOOL_B_ID,
  SCHOOL_C_ID,
  deterministicUuid,
} from './constants'
import { linkGuardian } from './parentSchools'
import { openAccount } from './teacherSchools'
import type { MockDatabaseState, MockUserRecord } from './types'

export function seedSeveralRoles(db: MockDatabaseState) {
  seedDirectorTeacher(db)
  seedCashierParent(db)
}

function childIn(db: MockDatabaseState, school: string, level: string, position: number) {
  const classroom = db.classrooms.find((c) => c.school === school && c.level_name === level)!.id
  return db.enrollments.filter((e) => e.classroom === classroom).at(position)!.student
}

/**
 * Dirige les Palmiers et y enseigne en CE1 et CE2, tient la caisse à Horizon, a un enfant dans
 * chaque école. L'École Les Lauriers lui propose aussi sa caisse.
 */
function seedDirectorTeacher(db: MockDatabaseState) {
  const teacher = db.teachers.find((t) => t.email === 'enseignant.ce1.en@ecole-demo-a.test')!
  Object.assign(teacher, {
    first_name: 'Paul',
    last_name: 'Essomba',
    email: DEMO_DIRECTOR_TEACHER,
    monthly_salary: null,
    contract_type: 'HOURLY',
    hourly_rate: 1500,
  })
  const account = openAccount(db, teacher, deterministicUuid('10000000', 900_003))
  account.role = 'SCHOOL_ADMIN'

  db.staffAccesses.push({ user: account.id, school: SCHOOL_B_ID, role: 'CASHIER' })
  const { first_name, last_name, phone } = account
  db.staffRequests.push({
    id: deterministicUuid('b8000000', 1),
    user: account.id,
    school: SCHOOL_C_ID,
    role: 'CASHIER',
    first_name,
    last_name,
    phone,
    created_at: '2026-06-13T08:00:00Z',
  })
  const first = childIn(db, SCHOOL_A_ID, 'CM1', -1)
  linkGuardian(db, account, SCHOOL_A_ID, first, 900_020, account.id)
  const second = childIn(db, SCHOOL_B_ID, 'CP1', -2)
  linkGuardian(db, account, SCHOOL_B_ID, second, 900_021, account.id)
}

/** Tient la caisse des Palmiers, où son enfant est en CE1. */
function seedCashierParent(db: MockDatabaseState) {
  const account: MockUserRecord = {
    id: deterministicUuid('10000000', 900_004),
    email: DEMO_CASHIER_PARENT,
    first_name: 'Brigitte',
    last_name: 'Kamdem',
    role: 'CASHIER',
    phone: '+237 670000014',
    password: DEMO_PASSWORD,
    schoolId: SCHOOL_A_ID,
    isActive: true,
    dateJoined: '2025-08-15T09:00:00Z',
    assignedClassroomIds: [],
  }
  db.users.push(account)
  linkGuardian(db, account, SCHOOL_A_ID, childIn(db, SCHOOL_A_ID, 'CE1', 0), 900_022, account.id)
}
