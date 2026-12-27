import {
  DEMO_PASSWORD,
  DEMO_TEACHER_TWO_SCHOOLS,
  SCHOOL_A_ID,
  SCHOOL_B_ID,
  SCHOOL_C_ID,
  deterministicUuid,
} from './constants'
import type { MockDatabaseState, MockTeacherRecord, MockUserRecord } from './types'

/**
 * Enseignant de démonstration dans deux écoles : CE1 et CE2 aux Palmiers, CM1 à Horizon,
 * et une demande de l'École Les Lauriers. Chaque école garde sa propre fiche et son salaire.
 */
export function seedTeacherSchools(db: MockDatabaseState) {
  const main = db.teachers.find(
    (t) => t.school === SCHOOL_A_ID && t.email === DEMO_TEACHER_TWO_SCHOOLS,
  )!
  const user = deterministicUuid('10000000', 900_001)
  openAccount(db, main, user)

  const horizon = addRecord(db, main, SCHOOL_B_ID, 900_001, user)
  replaceTeacher(db, SCHOOL_B_ID, 'CM1', horizon.id)

  const lauriers = addRecord(db, main, SCHOOL_C_ID, 900_002, null)
  db.classroomTeachers.push({
    id: deterministicUuid('aaaaaaaa', 900_001),
    school: SCHOOL_C_ID,
    classroom: db.classrooms.find((c) => c.school === SCHOOL_C_ID)!.id,
    teacher: lauriers.id,
    section: 'FR',
  })
  db.teacherLinkRequests.push({
    id: deterministicUuid('b7000000', 900_001),
    teacher: lauriers.id,
    teacher_user: user,
    created_at: '2026-06-11T08:00:00Z',
  })
}

export function openAccount(db: MockDatabaseState, teacher: MockTeacherRecord, id: string) {
  teacher.user = id
  const account: MockUserRecord = {
    id,
    email: teacher.email,
    first_name: teacher.first_name,
    last_name: teacher.last_name,
    role: 'TEACHER',
    phone: teacher.phone,
    password: DEMO_PASSWORD,
    schoolId: teacher.school,
    isActive: true,
    dateJoined: teacher.created_at,
    assignedClassroomIds: [],
  }
  db.users.push(account)
  return account
}

/** `account` vaut `null` tant que l'enseignant n'a pas accepté l'école. */
export function addRecord(
  db: MockDatabaseState,
  person: MockTeacherRecord,
  school: string,
  index: number,
  account: string | null,
): MockTeacherRecord {
  const record = {
    ...person,
    id: deterministicUuid('99999999', index),
    school,
    user: account,
    monthly_salary: 90_000,
  }
  db.teachers.push(record)
  return record
}

function replaceTeacher(db: MockDatabaseState, school: string, name: string, teacher: string) {
  const classroom = db.classrooms.find((c) => c.school === school && c.name === name)!.id
  const slot = db.classroomTeachers.find((ct) => ct.classroom === classroom && ct.section === 'FR')!
  db.subjects
    .filter((s) => s.classroom === classroom && s.teacher === slot.teacher)
    .forEach((s) => (s.teacher = teacher))
  slot.teacher = teacher
}
