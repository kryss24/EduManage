import type { ManageableUserRole, SchoolUserDto } from '../../../api/types/schoolsUsers'
import type { SpaceRole } from '../../../types/auth'
import { mockDb, nextMockUuid } from '../../db'
import type { MockStaffRequestRecord, MockUserRecord } from '../../seed'
import { givenSchoolIds, schoolIdsIn, spacesOf } from '../../spaces'

const ROLES: SpaceRole[] = ['SCHOOL_ADMIN', 'TEACHER', 'CASHIER', 'PARENT']

const accessKey = (user: string, school: string) => `${user}:${school}`

/** Rôles donnés par cette école. Une école n'apprend jamais ceux donnés ailleurs. */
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
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    phone: user.phone,
    role: roles[0]!,
    roles,
    school,
    is_active: user.isActive && !mockDb.closedAccesses.has(accessKey(user.id, school)),
    date_joined: user.dateJoined,
  }
}

/** Coupe ou rouvre ce que cette école a donné, sans toucher aux autres. */
export function setMemberActive(user: MockUserRecord, school: string, active: boolean) {
  const elsewhere = spacesOf(user.id).some((role) =>
    schoolIdsIn(user.id, role).some((id) => id !== school),
  )
  if (active) {
    mockDb.closedAccesses.delete(accessKey(user.id, school))
    user.isActive = true
  } else if (elsewhere) {
    mockDb.closedAccesses.add(accessKey(user.id, school))
  } else {
    user.isActive = false
  }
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
