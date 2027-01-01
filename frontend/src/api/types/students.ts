export type StudentGender = 'M' | 'F'
export type GuardianRelationship = 'FATHER' | 'MOTHER' | 'TUTOR' | 'OTHER' | ''

export interface StudentGuardianDto {
  guardian_id: string
  first_name: string
  last_name: string
  phone: string
  email?: string
  relationship: GuardianRelationship
  /** Un compte lui a été ouvert, même s'il ne s'est pas encore connecté */
  has_account?: boolean
  /** Après un rattachement : ce qui n'a pas pu être fait, en français. */
  warnings?: string[]
}

export interface GuardianInput {
  /** Fiche déjà connue de l'école ; ne part pas dans l'envoi de l'élève. */
  guardian_id?: string
  first_name?: string
  last_name: string
  phone: string
  email?: string
  relationship?: GuardianRelationship
  /** Ouvre son compte et lui envoie l'invitation */
  create_account?: boolean
  /** Lu sur sa fiche ; ne part pas dans l'envoi. */
  has_account?: boolean
}

export interface GuardianOptionDto {
  id: string
  school: string
  first_name: string
  last_name: string
  phone: string
  email?: string
  has_account?: boolean
  /** Après un enregistrement : ce qui n'a pas pu être fait, en français. */
  warnings?: string[]
}

export interface StudentEnrollmentSummaryDto {
  id: string
  classroom: string
  classroom_name: string
  academic_year: string
  academic_year_label: string
}

export interface StudentTeacherContactDto {
  id: string
  full_name: string
  phone?: string
  email?: string
}

export interface StudentClassroomTeachersDto {
  fr_teacher: StudentTeacherContactDto | null
  en_teacher: StudentTeacherContactDto | null
}

export interface StudentListItemDto {
  id: string
  school: string
  matricule: string
  first_name: string
  last_name: string
  birth_date: string
  gender: StudentGender
  photo_url: string | null
  /** Un parent a refusé la photo : l'école ne peut pas en ajouter. */
  photo_refused: boolean
  is_active?: boolean
  current_enrollment: StudentEnrollmentSummaryDto | null
  guardians: StudentGuardianDto[]
  created_at: string
  updated_at: string
}

export interface StudentDetailDto extends StudentListItemDto {
  /** Après un enregistrement : ce qui n'a pas pu être fait, en français. */
  warnings?: string[]
  classroom_teachers: StudentClassroomTeachersDto
}

export interface StudentCreateInput {
  first_name: string
  last_name: string
  birth_date: string
  gender: StudentGender
  classroom: string
  guardians: GuardianInput[]
  is_active?: boolean
}

export interface StudentUpdateInput {
  first_name?: string
  last_name?: string
  birth_date?: string
  gender?: StudentGender
  classroom?: string
  guardians?: GuardianInput[]
  is_active?: boolean
}

export type AttachGuardianInput =
  | {
      guardian_id: string
      relationship?: GuardianRelationship
      create_account?: boolean
    }
  | GuardianInput

export interface PhotoUploadResponse {
  photo_url: string
}
