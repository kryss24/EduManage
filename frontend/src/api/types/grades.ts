import type { GradeStep } from './schoolSettings'
import type { LanguageSection } from './teachersSubjects'

export type EntryStatus = 'NOT_STARTED' | 'PARTIAL' | 'COMPLETE'

export type GradeWorkflowStatus = 'OPEN' | 'SUBMITTED' | 'VALIDATED' | 'PUBLISHED'

export type PassStatus = 'PASS' | 'FAIL'

/**
 * Abstraction GradeEntry : isole la granularité actuelle (1 note par élève,
 * matière et séquence) pour faciliter une évolution future vers des sous-évaluations.
 */
export interface GradeEntry {
  studentId: string
  value: number | null
  updatedAt?: string | null
}

export interface SubjectGradeStatusDto {
  subject: string
  subject_name: string
  classroom: string
  classroom_name: string
  coefficient: number
  teacher: string
  teacher_name: string
  teacher_section: LanguageSection
  graded_count: number
  total_students: number
  entry_status: EntryStatus
  class_average: number | null
  workflow_status: GradeWorkflowStatus
  can_edit: boolean
}

export interface SubjectStatusesResponseDto {
  sequence: {
    id: string
    number: number
    trimester: number
  } | null
  results: SubjectGradeStatusDto[]
}

export interface GradeGridRowDto {
  student: string
  matricule: string
  first_name: string
  last_name: string
  value: number | null
  updated_at: string | null
}

export interface GradeGridDto {
  subject: {
    id: string
    name: string
    coefficient: number
    classroom: string
    classroom_name: string
    teacher: string
    teacher_name: string
    teacher_section: LanguageSection
  }
  sequence: {
    id: string
    number: number
    trimester: number
    academic_year: string
    academic_year_label: string
  }
  is_year_archived: boolean
  can_edit: boolean
  lock_reason?: string | null
  workflow_status: GradeWorkflowStatus
  graded_count: number
  total_students: number
  entry_status: EntryStatus
  class_average: number | null
  average_is_provisional: boolean
  /** Précision choisie par l'école ; 0,25 si absente */
  grade_step?: GradeStep
  rows: GradeGridRowDto[]
}

export interface GradeGridSaveInput {
  subject: string
  sequence: string
  grades: Array<{
    student: string
    value: number | null
    /** Version connue du client ; prise en compte si `detect_conflicts`. */
    base_updated_at?: string | null
  }>
  /** Refus note par note au lieu d'un écrasement ou d'un 409 global (saisie hors connexion). */
  detect_conflicts?: boolean
}

export interface GradeGridSaveRowResultDto {
  student: string
  status: 'saved' | 'error' | 'conflict'
  value: number | null
  error?: string
  updated_at?: string | null
  /** Présents si `status` vaut `conflict`. */
  code?: 'newer_value' | 'sequence_locked'
  server_value?: number | null
  server_updated_at?: string | null
}

export interface GradeGridSaveResponseDto {
  subject: string
  sequence: string
  saved_count: number
  error_count: number
  graded_count: number
  total_students: number
  entry_status: EntryStatus
  class_average: number | null
  average_is_provisional: boolean
  results: GradeGridSaveRowResultDto[]
}

export interface GradeRecordDto {
  id: string
  student: string
  student_matricule: string
  student_name: string
  classroom: string
  classroom_name: string
  subject: string
  subject_name: string
  coefficient: number
  sequence: string
  sequence_number: number
  value: number
  pass_status: PassStatus
  updated_at: string
}

export interface GradeRecordsResponseDto {
  count: number
  next: string | null
  previous: string | null
  results: GradeRecordDto[]
  summary: {
    average: number | null
    average_is_provisional: boolean
    pass_threshold: number
    pass_count: number
    fail_count: number
  }
}

export interface StudentGradeItemDto {
  id: string
  subject: string
  subject_name: string
  coefficient: number
  sequence: string
  sequence_number: number
  value: number
  updated_at: string
}

export interface SequenceEvolutionPointDto {
  sequence_id: string
  sequence_number: number
  label: string
  average: number | null
}

export interface StudentGradesResponseDto {
  student: string
  academic_year: string | null
  academic_year_label: string | null
  average?: number | null
  average_is_provisional?: boolean
  pass_threshold?: number
  pass_status?: PassStatus | null
  grades: StudentGradeItemDto[]
  evolution: SequenceEvolutionPointDto[]
}

export interface ClassroomGradeStudentSummaryDto {
  student_id: string
  matricule: string
  first_name: string
  last_name: string
  average?: number | null
  rank?: number | null
  appreciation?: string | null
  graded_subjects_count: number
  total_subjects_count: number
}

export interface ClassroomGradesSummaryDto {
  classroom: string
  sequence: string | null
  workflow_status?: GradeWorkflowStatus
  average_is_provisional?: boolean
  students: ClassroomGradeStudentSummaryDto[]
  evolution: SequenceEvolutionPointDto[]
}

export type GradeWorkflowHistoryAction = 'SUBMITTED' | 'VALIDATED' | 'RETURNED' | 'PUBLISHED'

export interface GradeWorkflowItemDto {
  classroom: string
  classroom_name: string
  level_name: string
  sequence: string
  sequence_number: number
  trimester: number
  academic_year: string
  academic_year_label: string
  is_year_archived: boolean
  workflow_status: GradeWorkflowStatus
  total_subjects: number
  completed_subjects: number
  entered_grades: number
  total_expected_grades: number
  missing_grades: number
  last_return_comment: string | null
  submitted_by_name: string | null
  submitted_at: string | null
  validated_by_name: string | null
  validated_at: string | null
  published_by_name: string | null
  published_at: string | null
  /** La personne qui consulte enseigne une matière de cette classe. */
  own_grades?: boolean
  /** Un enseignant de cette classe y a son propre enfant. */
  own_child?: boolean
}

export interface GradeWorkflowListResponseDto {
  results: GradeWorkflowItemDto[]
}

export interface GradeWorkflowSubjectItemDto {
  subject: string
  subject_name: string
  coefficient: number
  teacher_name: string
  graded_count: number
  total_students: number
  entry_status: EntryStatus
  class_average: number | null
  own_grades?: boolean
  own_child?: boolean
}

export interface GradeWorkflowHistoryEntryDto {
  id: string
  action: GradeWorkflowHistoryAction
  from_status: GradeWorkflowStatus
  to_status: GradeWorkflowStatus
  actor_name: string
  comment: string | null
  created_at: string
  /** Validation par une personne qui enseigne dans la classe : le journal le mentionne. */
  own_grades?: boolean
}

export interface GradeWorkflowDetailDto {
  summary: GradeWorkflowItemDto
  subjects: GradeWorkflowSubjectItemDto[]
  students: ClassroomGradeStudentSummaryDto[]
  history: GradeWorkflowHistoryEntryDto[]
}

export interface GradeWorkflowMissingStudentDto {
  student_id: string
  matricule: string
  full_name: string
}

export interface GradeWorkflowMissingSubjectDto {
  subject: string
  subject_name: string
  teacher_name: string
  missing_count: number
  total_students: number
  missing_students: GradeWorkflowMissingStudentDto[]
}

export interface GradeWorkflowTargetInput {
  classroom: string
  sequence: string
}

export interface GradeWorkflowReturnInput extends GradeWorkflowTargetInput {
  comment: string
}

export interface GradeWorkflowPublishInput extends GradeWorkflowTargetInput {
  confirm_irreversible: boolean
}
