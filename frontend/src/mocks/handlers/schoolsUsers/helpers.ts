import type { SchoolPlan, ManageableUserRole } from '../../../api/types/schoolsUsers'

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
