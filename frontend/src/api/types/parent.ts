import type { Outcome } from './yearPlans'
import type { SequenceEvolutionPointDto } from './grades'
import type { ChildHonorRollDto } from './honorRolls'
import type { StudentTuitionStatus } from './payments'

/** École d'un des enfants du parent. */
export interface ParentSchoolDto {
  id: string
  name: string
  /** Mots et demandes : selon l'offre de l'école. */
  can_message: boolean
}

/** Une école a indiqué le parent ; rien n'est relié sans son accord. */
export interface ParentSchoolRequestDto {
  id: string
  school_name: string
  /** Prénom et initiale seulement, avant l'accord. */
  student_names: string[]
  created_at: string
}

export interface ParentSchoolsResponseDto {
  results: ParentSchoolDto[]
  requests: ParentSchoolRequestDto[]
}

export interface ParentChildDto {
  school: string
  school_name: string
  student_id: string
  matricule: string
  first_name: string
  last_name: string
  classroom: string
  classroom_name: string
  academic_year: string
  academic_year_label: string
  fr_teacher_name: string | null
  en_teacher_name: string | null
}

export interface ParentSequenceOptionDto {
  id: string
  number: number
  trimester: number
  is_published: boolean
}

export interface ParentOverviewGradeDto {
  subject_id: string
  subject_name: string
  coefficient: number
  value: number
  appreciation: string | null
}

export interface ParentTuitionSummaryDto {
  overall_status: StudentTuitionStatus
  total_due: number
  total_paid: number
  total_remaining: number
  next_installment: {
    label: string
    due_date: string
    remaining_amount: number
  } | null
}

export interface ParentChildOverviewDto {
  child: ParentChildDto
  sequences: ParentSequenceOptionDto[]
  selected_sequence: ParentSequenceOptionDto | null
  overall_average: number | null
  rank: number | null
  class_size: number
  appreciation: string | null
  recent_grades: ParentOverviewGradeDto[]
  evolution: SequenceEvolutionPointDto[]
  tuition_summary: ParentTuitionSummaryDto
}

export interface ParentResultSubjectDto {
  subject_id: string
  subject_name: string
  coefficient: number
  teacher_name: string
  value: number | null
  class_average: number | null
  appreciation: string | null
}

/** Une année de l'enfant dans l'école, l'année en cours d'abord. */
export interface ParentChildYearDto {
  id: string
  label: string
  is_active: boolean
  classroom_name: string
  /** 0 aussi quand l'école ne réclame plus le reste */
  remaining_amount: number
}

export interface ParentChildResultsDto {
  years: ParentChildYearDto[]
  /** `null` tant que les six séquences ne sont pas publiées */
  annual: {
    average: number
    /** Connue une fois la nouvelle année commencée */
    outcome: Outcome | null
    next_classroom_name: string
  } | null
  child: ParentChildDto
  sequences: ParentSequenceOptionDto[]
  selected_sequence: ParentSequenceOptionDto | null
  is_published: boolean
  overall_average: number | null
  rank: number | null
  class_size: number
  appreciation: string | null
  subjects: ParentResultSubjectDto[]
  /** Toutes années confondues, du plus récent au plus ancien */
  honor_rolls: ChildHonorRollDto[]
}

export type ParentNotificationCategory = 'GRADES' | 'PAYMENT' | 'GENERAL' | 'ATTENDANCE'

export interface ParentNotificationDto {
  id: string
  school: string
  school_name: string
  title: string
  message: string
  category: ParentNotificationCategory
  is_read: boolean
  student_id: string | null
  /** Page de l'application à ouvrir, vide s'il n'y en a pas. */
  link: string
  created_at: string
}

export interface ParentNotificationsResponseDto {
  /** Toutes écoles confondues, même quand la liste est filtrée. */
  unread_count: number
  unread_by_school: Record<string, number>
  results: ParentNotificationDto[]
}

export interface ParentProfileDto {
  id: string
  first_name: string
  last_name: string
  email: string
  phone: string
  children_count: number
}

export interface ParentProfileUpdateInput {
  first_name: string
  last_name: string
  phone: string
}
