import type { SpaceRole } from '../types/auth'
import { mockDb } from './db'
import type { MockUserRecord } from './seed'

const SPACES: SpaceRole[] = ['PARENT', 'TEACHER']

const isSpace = (role: string | null): role is SpaceRole => SPACES.some((space) => space === role)

/** Fiches reliées à ce compte, actives ou non. */
function recordsOf(userId: string, space: SpaceRole) {
  return space === 'TEACHER'
    ? mockDb.teachers.filter((t) => t.user === userId)
    : mockDb.guardians.filter((g) => g.user === userId).map((g) => ({ ...g, is_active: true }))
}

function schoolsIn(userId: string, space: SpaceRole): string[] {
  const linked = new Set(
    recordsOf(userId, space)
      .filter((r) => r.is_active)
      .map((r) => r.school),
  )
  return mockDb.schools.filter((s) => s.is_active && linked.has(s.id)).map((s) => s.id)
}

/** Espaces ouverts à ce compte. Une école qui coupe un espace ne touche pas à l'autre. */
export function spacesOf(userId: string): SpaceRole[] {
  const role = mockDb.users.find((u) => u.id === userId)?.role ?? null
  if (!isSpace(role)) return []
  const spaces = SPACES.filter(
    (space) =>
      schoolsIn(userId, space).length > 0 ||
      // Compte créé sans fiche : il garde l'espace de son rôle
      (space === role && recordsOf(userId, space).length === 0),
  )
  return spaces.length > 0 ? spaces : [role]
}

/** Demandes d'école sans réponse, pour les deux espaces. */
export function spaceRequests(userId: string) {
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
  return [...asParent, ...asTeacher]
}

/** Avant l'accord, le nom complet de l'élève n'est pas révélé. */
export function guardianStudentNames(guardian: string): string[] {
  return mockDb.studentGuardians
    .filter((sg) => sg.guardian === guardian)
    .map((sg) => mockDb.students.find((s) => s.id === sg.student)!)
    .map((s) => `${s.first_name} ${s.last_name.charAt(0)}.`)
}

export function pendingSpacesOf(userId: string): SpaceRole[] {
  const open = spacesOf(userId)
  const asked = new Set(spaceRequests(userId).map((r) => r.role))
  return SPACES.filter((space) => asked.has(space) && !open.includes(space))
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
  if (role === user.role) return user
  return { ...user, role, schoolId: schoolsIn(user.id, role)[0] ?? null, assignedClassroomIds: [] }
}

/** Le compte enregistré, à modifier à la place de sa vue dans un espace. */
export function accountOf(user: MockUserRecord): MockUserRecord {
  return mockDb.users.find((u) => u.id === user.id)!
}
