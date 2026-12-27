import type { FeeYearSummaryDto } from './fees'
import type { StudentTuitionStatus } from './payments'
import type { GradeWorkflowStatus, SequenceEvolutionPointDto } from './grades'

export interface SchoolEvolutionPointDto extends SequenceEvolutionPointDto {
  /** Nombre de classes dont les résultats sont publiés pour cette séquence. */
  published_classrooms_count: number
}

export interface ClassroomHeadcountDto {
  classroom: string
  classroom_name: string
  students_count: number
  girls_count: number
  boys_count: number
  /** Moyenne des séquences publiées de l'année, `null` si rien n'est publié. */
  average: number | null
}

/** Mouvements d'un mois de l'année scolaire, en FCFA entiers. */
export interface DashboardCashFlowDto {
  /** `AAAA-MM` */
  month: string
  tuition_collected: number
  salaries_paid: number
}

export interface DashboardTuitionStatusDto {
  status: StudentTuitionStatus
  students_count: number
}

export interface DashboardAverageRangeDto {
  /** Bornes sur 20 : `min` incluse, `max` exclue (sauf 20). */
  min: number
  max: number
  students_count: number
}

export interface DashboardGradeProgressDto {
  classroom: string
  classroom_name: string
  sequences: {
    sequence: string
    sequence_number: number
    /** `EMPTY` : aucune note saisie. */
    status: GradeWorkflowStatus | 'EMPTY'
  }[]
}

export interface DashboardTuitionDto {
  total_expected: number
  total_collected: number
  total_remaining: number
  recovery_rate: number
  overdue_students_count: number
  /** Répartition des élèves inscrits, statuts sans élève absents. */
  statuses: DashboardTuitionStatusDto[]
}

export interface DashboardActivityDto {
  id: string
  /** Phrase lisible, sans nom d'élève ni montant. */
  label: string
  actor_name: string
  created_at: string
}

export interface AdminDashboardDto {
  /** `null` : école neuve, sans année scolaire. */
  academic_year: string | null
  academic_year_label: string | null
  available_years: FeeYearSummaryDto[]
  students_count: number
  girls_count: number
  boys_count: number
  teachers_count: number
  classrooms_count: number
  /** Moyenne des séquences publiées de l'année, `null` si rien n'est publié. */
  school_average: number | null
  evolution: SchoolEvolutionPointDto[]
  headcounts: ClassroomHeadcountDto[]
  tuition: DashboardTuitionDto
  cash_flow: DashboardCashFlowDto[]
  average_distribution: DashboardAverageRangeDto[]
  grade_progress: DashboardGradeProgressDto[]
  recent_activities: DashboardActivityDto[]
}

export interface TeacherDashboardSubjectDto {
  subject: string
  subject_name: string
  entered_count: number
  expected_count: number
  evolution: SequenceEvolutionPointDto[]
}

export interface TeacherDashboardClassroomDto {
  classroom: string
  classroom_name: string
  students_count: number
  /** Statut de la séquence en cours : la saisie n'est possible que si `OPEN`. */
  workflow_status: GradeWorkflowStatus
  subjects: TeacherDashboardSubjectDto[]
}

export interface TeacherDashboardDto {
  academic_year: string | null
  academic_year_label: string | null
  sequence: { id: string; number: number; start_date: string; end_date: string } | null
  classrooms_count: number
  students_count: number
  entered_count: number
  expected_count: number
  classrooms: TeacherDashboardClassroomDto[]
}
