import type { UserRole } from '../../types/auth'

export type SchoolPlan = 'STARTER' | 'STANDARD' | 'PREMIUM'

export interface SchoolDto {
  id: string
  name: string
  city: string
  plan: SchoolPlan
  currency: string
  timezone: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface SchoolInput {
  name: string
  city: string
  plan: SchoolPlan
  currency: string
  timezone: string
  is_active?: boolean
}

/** Invité à la création : l'école naît avec une direction. */
export interface FirstAdminInput {
  email: string
  first_name: string
  last_name: string
}

export type SchoolCreateInput = SchoolInput & { admin?: FirstAdminInput }

export type ManageableUserRole = Exclude<UserRole, 'SUPER_ADMIN'>

export interface SchoolUserDto {
  id: string
  email: string
  first_name: string
  last_name: string
  phone?: string
  role: ManageableUserRole
  /** Rôles donnés par cette école, jamais ceux donnés ailleurs. */
  roles?: ManageableUserRole[]
  /** Parmi `roles`, ceux que cette école a coupés. */
  closed_roles?: ManageableUserRole[]
  school: string
  is_active: boolean
  date_joined: string
}

export interface CreateSchoolUserInput {
  email: string
  first_name: string
  last_name: string
  phone?: string
  role: ManageableUserRole
}

export interface CreateSchoolUserResponse extends SchoolUserDto {
  invitation_sent: boolean
}

export interface UpdateSchoolUserInput {
  first_name?: string
  last_name?: string
  phone?: string
  role?: ManageableUserRole
  is_active?: boolean
}

export interface PasswordResetRequestInput {
  email: string
}

export interface PasswordResetConfirmInput {
  token: string
  new_password: string
  confirm_password: string
}

export interface MessageDetailResponse {
  detail: string
}
