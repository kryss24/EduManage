import { mockDb, nextMockUuid } from './db'
import type { MockGuardianRecord, MockTeacherRecord, MockUserRecord } from './seed'

const EMAIL_NEEDED = 'Une adresse e-mail est nécessaire à la création du compte.'
const EMAIL_TAKEN = 'Cette adresse e-mail est déjà utilisée.'

const findAccount = (email: string) =>
  mockDb.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase())

function inviteNewAccount(
  person: MockGuardianRecord | MockTeacherRecord,
  role: 'PARENT' | 'TEACHER',
): string {
  const account: MockUserRecord = {
    id: nextMockUuid('10000000'),
    email: person.email.trim().toLowerCase(),
    first_name: person.first_name,
    last_name: person.last_name,
    phone: person.phone || undefined,
    role,
    password: `unusable-${Date.now()}-${Math.random()}`,
    schoolId: person.school,
    isActive: true,
    dateJoined: new Date().toISOString(),
    assignedClassroomIds: [],
  }
  mockDb.users.push(account)
  mockDb.passwordResetTokens.set(`invite-${account.id}`, {
    userId: account.id,
    expiresAt: Date.now() + 48 * 60 * 60 * 1000,
  })
  return account.id
}

/** Compte relié, ou en attente de l'accord de son titulaire : l'école voit la même chose. */
export const guardianHasAccount = ({ id, user }: MockGuardianRecord) =>
  user !== null || mockDb.parentLinkRequests.some((r) => r.guardian === id)

export const teacherAccount = ({ id, user }: MockTeacherRecord): string | null =>
  user ?? mockDb.teacherLinkRequests.find((r) => r.teacher === id)?.teacher_user ?? null

/** Ce qui empêche d'ouvrir un compte de parent avec cette adresse, ou `null`. */
export function parentAccountRefusal(school: string, email: string): string | null {
  if (!email.trim()) return EMAIL_NEEDED
  const account = findAccount(email)
  if (!account) return null
  const isTaken = mockDb.guardians.some((g) => g.school === school && g.user === account.id)
  return account.role === 'SUPER_ADMIN' || isTaken ? EMAIL_TAKEN : null
}

/** Ouvre le compte d'un tuteur. Renvoie ce qui l'empêche, ou `null`. */
export function openGuardianAccount(guardian: MockGuardianRecord): string | null {
  if (guardianHasAccount(guardian)) return null
  const refusal = parentAccountRefusal(guardian.school, guardian.email)
  if (refusal) return refusal
  const account = findAccount(guardian.email)
  if (!account) {
    guardian.user = inviteNewAccount(guardian, 'PARENT')
    return null
  }
  mockDb.parentLinkRequests.push({
    id: nextMockUuid('b6000000'),
    guardian: guardian.id,
    parent_user: account.id,
    created_at: new Date().toISOString(),
  })
  return null
}

/** Ouvre le compte d'un enseignant. Renvoie ce qui l'empêche, ou `null`. */
export function openTeacherAccount(teacher: MockTeacherRecord): string | null {
  if (teacherAccount(teacher)) return null
  const account = findAccount(teacher.email)
  if (!account) {
    teacher.user = inviteNewAccount(teacher, 'TEACHER')
    return null
  }
  const isTaken = mockDb.teachers.some((t) => t.school === teacher.school && t.user === account.id)
  if (account.role === 'SUPER_ADMIN' || isTaken) return EMAIL_TAKEN
  mockDb.teacherLinkRequests.push({
    id: nextMockUuid('b7000000'),
    teacher: teacher.id,
    teacher_user: account.id,
    created_at: new Date().toISOString(),
  })
  return null
}
