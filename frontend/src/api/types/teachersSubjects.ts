export type LanguageSection = 'FR' | 'EN'

/** Salaire fixe chaque mois, ou payé à l'heure */
export type ContractType = 'PERMANENT' | 'HOURLY'

export interface TeacherAssignmentDto {
  id: string
  classroom: string
  classroom_name: string
  academic_year: string
  academic_year_label: string
  section: LanguageSection
}

export interface TeacherDto {
  id: string
  school: string
  user: string | null
  first_name: string
  last_name: string
  email: string
  phone?: string
  language_section: LanguageSection
  is_active: boolean
  /** Accès de son compte à cette école ; `null` sans compte. */
  account_is_active?: boolean | null
  /** Présent uniquement pour SUPER_ADMIN, SCHOOL_ADMIN et CASHIER ; omis pour les autres rôles. */
  monthly_salary?: number | null
  /** Mêmes rôles que le salaire */
  contract_type?: ContractType
  hourly_rate?: number | null
  assignments: TeacherAssignmentDto[]
  subjects_count: number
  created_at: string
  updated_at: string
}

export interface SubjectDto {
  id: string
  school: string
  classroom: string
  classroom_name: string
  teacher: string
  teacher_name: string
  teacher_section: LanguageSection
  name: string
  coefficient: number
  created_at: string
  updated_at: string
}

export interface TeacherDetailDto extends TeacherDto {
  subjects: SubjectDto[]
}

export interface TeacherCreateInput {
  first_name: string
  last_name: string
  email: string
  phone?: string
  language_section: LanguageSection
  monthly_salary?: number | null
  contract_type?: ContractType
  /** Obligatoire pour un vacataire */
  hourly_rate?: number | null
  classroom_ids?: string[]
  is_active?: boolean
  /** Ouvre son compte et lui envoie l'invitation */
  create_account?: boolean
}

export type TeacherUpdateInput = Partial<TeacherCreateInput> & {
  /** Coupe aussi son poste d'enseignant dans cette école, sans toucher à ses autres rôles. */
  deactivate_account?: boolean
}

export interface ClassroomTeacherItemDto {
  assignment_id: string
  teacher_id: string
  first_name: string
  last_name: string
  email: string
  phone?: string
  section: LanguageSection
}

export interface ClassroomTeachersResponse {
  classroom: string
  fr_teacher: ClassroomTeacherItemDto | null
  en_teacher: ClassroomTeacherItemDto | null
  is_complete: boolean
}

export interface SubjectInput {
  classroom: string
  teacher: string
  name: string
  coefficient: number
}

export interface BulkSubjectsItemInput {
  name: string
  coefficient: number
  teacher: string
}

export interface BulkSubjectsInput {
  classroom: string
  items: BulkSubjectsItemInput[]
}

export interface BulkSubjectsResponse {
  created: SubjectDto[]
  count: number
}
