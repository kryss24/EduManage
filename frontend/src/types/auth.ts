export type UserRole =
  | 'SUPER_ADMIN'
  | 'SCHOOL_ADMIN'
  | 'TEACHER'
  | 'PARENT'
  | 'CASHIER'

export type AccessLevel = '-' | 'L' | 'E' | 'A'

export type FeatureKey =
  | 'tenants'
  | 'school_settings'
  | 'classrooms'
  | 'students'
  | 'teachers'
  | 'grades'
  | 'report_cards'
  | 'tuition_payments'
  | 'teacher_salaries'
  | 'financial_reports'
  | 'communications'

export type PermissionsMap = Record<FeatureKey, AccessLevel>

export interface AuthUser {
  id: string
  email: string
  first_name: string
  last_name: string
  role: UserRole
  phone?: string
}

export interface AuthSchool {
  id: string
  name: string
  currency: string
  timezone: string
}

export interface AuthSession {
  user: AuthUser
  school: AuthSchool | null
  permissions: PermissionsMap
}
