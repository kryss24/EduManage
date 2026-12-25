import type { SchoolPlan, ManageableUserRole, SchoolUserDto } from '../../../api/types/schoolsUsers'
import type { MockUserRecord } from '../../seed'

export const VALID_PLANS: readonly SchoolPlan[] = ['STARTER', 'STANDARD', 'PREMIUM']

export const SCHOOL_ADMIN_CREATABLE: readonly ManageableUserRole[] = [
  'TEACHER',
  'PARENT',
  'CASHIER',
]

export const SUPER_ADMIN_CREATABLE: readonly ManageableUserRole[] = [
  'SCHOOL_ADMIN',
  'TEACHER',
  'PARENT',
  'CASHIER',
]

export function serializeSchoolUser(user: MockUserRecord): SchoolUserDto {
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    phone: user.phone,
    role: user.role as ManageableUserRole,
    school: user.schoolId ?? '',
    is_active: user.isActive,
    date_joined: user.dateJoined,
  }
}
