import type { Post, SpaceRole, WorkRole } from '../types/auth'
import { mockDb } from './db'
import type { MockUserRecord } from './seed'

const WORK: WorkRole[] = ['SCHOOL_ADMIN', 'TEACHER', 'CASHIER']
const SPACES: SpaceRole[] = [...WORK, 'PARENT']

const isSpace = (role: string | null): role is SpaceRole => SPACES.some((space) => space === role)

/** Le compte enregistré, à modifier à la place de sa vue dans un espace. */
export function accountOf({ id }: Pick<MockUserRecord, 'id'>): MockUserRecord {
  return mockDb.users.find((u) => u.id === id)!
}

/** Ce que les écoles ont donné au compte pour ce rôle, actif ou non. */
function recordsOf(account: MockUserRecord, space: SpaceRole) {
  if (space === 'TEACHER') return mockDb.teachers.filter((t) => t.user === account.id)
  if (space === 'PARENT') {
    return mockDb.guardians
      .filter((g) => g.user === account.id)
      .map(({ school }) => ({ school, is_active: true }))
  }
  return mockDb.staffAccesses
    .filter((a) => a.user === account.id && a.role === space)
    .map(({ school }) => ({ school, is_active: true }))
}

/** Écoles qui ont donné ce rôle à ce compte, même si elles l'ont coupé depuis. */
export function givenSchoolIds(userId: string, space: SpaceRole): string[] {
  const account = accountOf({ id: userId })
  const records = recordsOf(account, space)
  const linked = new Set(records.filter((r) => r.is_active).map((r) => r.school))
  // La direction et la caisse n'ont pas de fiche ; un autre compte peut avoir été créé sans la sienne
  const isStaff = space === 'SCHOOL_ADMIN' || space === 'CASHIER'
  if (space === account.role && account.schoolId && (isStaff || records.length === 0)) {
    linked.add(account.schoolId)
  }
  return mockDb.schools.filter((s) => s.is_active && linked.has(s.id)).map((s) => s.id)
}

const accessKey = (user: string, school: string, role: SpaceRole) => `${user}:${school}:${role}`

export function isRoleClosed(user: string, school: string, role: SpaceRole): boolean {
  return mockDb.closedAccesses.has(accessKey(user, school, role))
}

/** Coupe ou rouvre un rôle donné par cette école, sans toucher aux autres. */
export function setRoleClosed(user: string, school: string, role: SpaceRole, closed: boolean) {
  const key = accessKey(user, school, role)
  if (closed) mockDb.closedAccesses.add(key)
  else mockDb.closedAccesses.delete(key)
}

/** Écoles où ce compte a ce rôle. */
export function schoolIdsIn(userId: string, space: SpaceRole): string[] {
  return givenSchoolIds(userId, space).filter((id) => !isRoleClosed(userId, id, space))
}

/** Rôles ouverts à ce compte. Une école qui en retire un ne touche pas aux autres. */
export function spacesOf(userId: string): SpaceRole[] {
  const { role } = accountOf({ id: userId })
  if (!isSpace(role)) return []
  const spaces = SPACES.filter((space) => schoolIdsIn(userId, space).length > 0)
  return spaces.length > 0 ? spaces : [role]
}

/** Postes du compte : un rôle de travail dans une école. */
export function postsOf(userId: string): Post[] {
  if (spacesOf(userId).length === 0) return []
  return WORK.flatMap((role) =>
    schoolIdsIn(userId, role).map((id) => {
      const { name, currency, timezone } = mockDb.schools.find((s) => s.id === id)!
      return { role, school: { id, name, currency, timezone } }
    }),
  )
}

/** Demandes d'école sans réponse, pour tous les rôles. */
export function spaceRequests(userId: string) {
  const asStaff = mockDb.staffRequests
    .filter((r) => r.user === userId)
    .map(({ id, role, school, created_at }) => ({
      id,
      role,
      school,
      student_names: [],
      created_at,
    }))
  const asTeacher = mockDb.teacherLinkRequests
    .filter((r) => r.teacher_user === userId)
    .map((r) => ({
      id: r.id,
      role: 'TEACHER' as const,
      school: mockDb.teachers.find((t) => t.id === r.teacher)!.school,
      student_names: [],
      created_at: r.created_at,
    }))
  const asParent = mockDb.parentLinkRequests
    .filter((r) => r.parent_user === userId)
    .map((r) => ({
      id: r.id,
      role: 'PARENT' as const,
      school: mockDb.guardians.find((g) => g.id === r.guardian)!.school,
      student_names: guardianStudentNames(r.guardian),
      created_at: r.created_at,
    }))
  return [...asParent, ...asTeacher, ...asStaff]
}

/** Avant l'accord, le nom complet de l'élève n'est pas révélé. */
export function guardianStudentNames(guardian: string): string[] {
  return mockDb.studentGuardians
    .filter((sg) => sg.guardian === guardian)
    .map((sg) => mockDb.students.find((s) => s.id === sg.student)!)
    .map((s) => `${s.first_name} ${s.last_name.charAt(0)}.`)
}

/**
 * Rôles qu'une demande ouvrirait. La direction et la caisse n'ont pas d'autre page pour répondre :
 * leurs demandes y figurent même si le rôle est déjà ouvert ailleurs.
 */
export function pendingSpacesOf(userId: string): SpaceRole[] {
  const open = spacesOf(userId)
  const asked = new Set(spaceRequests(userId).map((r) => r.role))
  return SPACES.filter(
    (space) =>
      asked.has(space) &&
      (space === 'SCHOOL_ADMIN' || space === 'CASHIER' || !open.includes(space)),
  )
}

/**
 * Le compte vu depuis un espace : son rôle et son école sont ceux de cet espace.
 * Copie quand l'espace n'est pas celui du compte : pour modifier le compte, voir `accountOf`.
 */
export function inSpace(user: MockUserRecord, requested: string | null): MockUserRecord {
  const spaces = spacesOf(user.id)
  if (spaces.length === 0) return user
  const own = isSpace(user.role) && spaces.includes(user.role) ? user.role : spaces[0]!
  const role = isSpace(requested) && spaces.includes(requested) ? requested : own
  const schools = schoolIdsIn(user.id, role)
  const keepsSchool = schools.length === 0 || schools.includes(user.schoolId ?? '')
  if (role === user.role && (keepsSchool || role === 'PARENT' || role === 'TEACHER')) return user
  return { ...user, role, schoolId: schools[0] ?? null, assignedClassroomIds: [] }
}
