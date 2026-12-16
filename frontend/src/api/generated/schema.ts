import type { AuthSchool, AuthUser, PermissionsMap } from '../../types/auth'

export interface LoginRequest {
  email: string
  password: string
}

export interface LoginResponse {
  access: string
  user: AuthUser
  school: AuthSchool | null
  permissions: PermissionsMap
}

export interface RefreshResponse {
  access: string
}

export interface MeResponse {
  user: AuthUser
  school: AuthSchool | null
  permissions: PermissionsMap
}

export interface ChangePasswordRequest {
  old_password: string
  new_password: string
}

export interface AcademicYearDto {
  id: string
  school: string
  label: string
  start_date: string
  end_date: string
  is_active: boolean
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface AcademicYearInput {
  label: string
  start_date: string
  end_date: string
}

export interface SequenceDto {
  id: string
  school: string
  academic_year: string
  number: number
  trimester: number
  start_date: string
  end_date: string
  created_at: string
  updated_at: string
}

export interface SequenceInput {
  academic_year: string
  number: number
  start_date: string
  end_date: string
}

export interface SequencePeriodInput {
  start_date: string
  end_date: string
}

export interface LevelDto {
  id: string
  school: string
  name: string
  order: number
  created_at: string
  updated_at: string
}

export interface LevelInput {
  name: string
  order?: number
}

export interface ClassroomDto {
  id: string
  school: string
  academic_year: string
  academic_year_label: string
  level: string
  level_name: string
  name: string
  students_count: number
  /** Champs prévus ultérieurement par le contrat : affichés uniquement si fournis par l'API. */
  capacity?: number | null
  subjects_count?: number | null
  created_at: string
  updated_at: string
}

export interface ClassroomCreateInput {
  academic_year: string
  level: string
  name: string
}

export interface ClassroomUpdateInput {
  level?: string
  name?: string
}

export interface AcademicContextDto {
  active_year: AcademicYearDto | null
  sequences: SequenceDto[]
  current_sequence: SequenceDto | null
  levels: LevelDto[]
}
