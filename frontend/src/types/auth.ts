export type UserRole = 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'TEACHER' | 'PARENT' | 'CASHIER'

/** Rôles qu'un même compte peut réunir. Le super administrateur garde un compte à part. */
export type SpaceRole = Exclude<UserRole, 'SUPER_ADMIN'>

export type WorkRole = Exclude<SpaceRole, 'PARENT'>

export type AccessLevel = '-' | 'L' | 'E' | 'A'

export type FeatureKey =
  | 'tenants'
  | 'school_settings'
  | 'classrooms'
  | 'students'
  | 'teachers'
  | 'grades'
  | 'attendance'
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
  /** Rôle de l'espace ouvert. */
  role: UserRole
  phone?: string
}

export interface AuthSchool {
  id: string
  name: string
  currency: string
  timezone: string
}

/** Poste : un rôle de travail dans une école. */
export interface Post {
  role: WorkRole
  school: AuthSchool
}

/** Ce qui est ouvert à l'écran. Pour un parent, toutes ses écoles à la fois : `null`. */
export type OpenedSpace =
  { space: 'PARENT'; school: null } | { space: WorkRole; school: AuthSchool }

export interface AuthSession {
  user: AuthUser
  school: AuthSchool | null
  permissions: PermissionsMap
  /** Rôles ouverts à ce compte ; vide pour le super administrateur. */
  spaces?: SpaceRole[]
  /** Rôles qu'une demande d'école, pas encore acceptée, ouvrirait. */
  pending_spaces?: SpaceRole[]
  posts?: Post[]
}
