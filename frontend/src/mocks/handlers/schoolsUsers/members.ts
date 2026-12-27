import type { ManageableUserRole, SchoolUserDto } from '../../../api/types/schoolsUsers'
import type { SpaceRole } from '../../../types/auth'
import { mockDb, nextMockUuid } from '../../db'
import type { MockStaffRequestRecord, MockUserRecord } from '../../seed'
import { givenSchoolIds, isRoleClosed, schoolIdsIn, setRoleClosed } from '../../spaces'

const ROLES: SpaceRole[] = ['SCHOOL_ADMIN', 'TEACHER', 'CASHIER', 'PARENT']

/** Rôles donnés par cette école, même coupés depuis. Une école n'apprend jamais ceux donnés ailleurs. */
export function rolesIn(user: MockUserRecord, school: string): ManageableUserRole[] {
  if (user.role === 'SUPER_ADMIN') return []
  const roles = ROLES.filter((role) => givenSchoolIds(user.id, role).includes(school))
  return roles.length === 0 && user.schoolId === school ? [user.role] : roles
}

export function schoolMembers(school: string): MockUserRecord[] {
  return mockDb.users.filter((u) => rolesIn(u, school).length > 0)
}

export function serializeSchoolUser(user: MockUserRecord, school: string): SchoolUserDto {
  const roles = rolesIn(user, school)
  const closed = user.isActive ? roles.filter((r) => isRoleClosed(user.id, school, r)) : roles
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    phone: user.phone,
    role: roles[0]!,
    roles,
    closed_roles: closed,
    school,
    is_active: closed.length < roles.length,
    date_joined: user.dateJoined,
  }
}

/** Coupe ou rouvre ces rôles dans cette école. Le compte se ferme avec son dernier accès. */
export function setRolesActive(
  user: MockUserRecord,
  school: string,
  active: boolean,
  roles = rolesIn(user, school),
) {
  // Compte fermé avant que ses rôles soient coupés un à un : rouvrir l'un ne rouvre pas les autres
  if (!user.isActive) {
    rolesIn(user, school).forEach((role) => setRoleClosed(user.id, school, role, true))
  }
  roles.forEach((role) => setRoleClosed(user.id, school, role, !active))
  user.isActive = active || ROLES.some((role) => schoolIdsIn(user.id, role).length > 0)
}

/** Le dernier rôle Direction ouvert de l'école ne se coupe pas. */
export function isLastAdmin(user: MockUserRecord, school: string): boolean {
  const admins = mockDb.users.filter(
    (u) => u.isActive && schoolIdsIn(u.id, 'SCHOOL_ADMIN').includes(school),
  )
  return admins.length === 1 && admins[0]!.id === user.id
}

/** Une proposition sans réponse ressemble à un nouveau compte : l'école n'apprend rien. */
export function serializeStaffRequest(request: MockStaffRequestRecord): SchoolUserDto {
  const { id, first_name, last_name, phone, role, school, created_at } = request
  const { email } = mockDb.users.find((u) => u.id === request.user)!
  return {
    id,
    email,
    first_name,
    last_name,
    phone,
    role,
    roles: [role],
    closed_roles: [],
    school,
    is_active: true,
    date_joined: created_at,
  }
}

export function requestStaffPost(fields: Omit<MockStaffRequestRecord, 'id' | 'created_at'>) {
  const request = {
    ...fields,
    id: nextMockUuid('b8000000'),
    created_at: new Date().toISOString(),
  }
  mockDb.staffRequests.push(request)
  return request
}
