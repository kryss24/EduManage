import {
  DEMO_PARENT_TEACHER,
  SCHOOL_A_ID,
  SCHOOL_B_ID,
  SCHOOL_C_ID,
  deterministicUuid,
} from './constants'
import { linkGuardian } from './parentSchools'
import { addRecord, openAccount } from './teacherSchools'
import type { MockDatabaseState } from './types'

/**
 * Compte de démonstration à la fois parent et enseignant : CM1 et CM2 aux Palmiers, un enfant
 * dans cette même école, un autre à Horizon, et une demande de l'École Les Lauriers.
 */
export function seedParentTeacher(db: MockDatabaseState) {
  const teacher = db.teachers.find((t) => t.email === DEMO_PARENT_TEACHER)!
  const account = openAccount(db, teacher, deterministicUuid('10000000', 900_002))

  const childIn = (school: string, level: string) => {
    const classroom = db.classrooms.find((c) => c.school === school && c.level_name === level)!.id
    return db.enrollments.filter((e) => e.classroom === classroom).at(-1)!.student
  }
  linkGuardian(db, account, SCHOOL_A_ID, childIn(SCHOOL_A_ID, 'CE1'), 900_010, account.id)
  const child = childIn(SCHOOL_B_ID, 'CP1')
  linkGuardian(db, account, SCHOOL_B_ID, child, 900_011, account.id)
  db.parentNotifications.push({
    id: deterministicUuid('b3000000', 21),
    school: SCHOOL_B_ID,
    parent_user: account.id,
    student_id: null,
    title: 'Réunion des parents',
    message: 'Elle aura lieu samedi à 9 h, dans la cour de l’école.',
    category: 'GENERAL',
    is_read: false,
    created_at: '2026-05-12T08:00:00Z',
  })

  const lauriers = addRecord(db, teacher, SCHOOL_C_ID, 900_003, null)
  db.teacherLinkRequests.push({
    id: deterministicUuid('b7000000', 900_002),
    teacher: lauriers.id,
    teacher_user: account.id,
    created_at: '2026-06-12T08:00:00Z',
  })
}
