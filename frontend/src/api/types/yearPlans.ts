import type { LanguageSection } from './teachersSubjects'

export type Outcome = 'ADMITTED' | 'REPEATS' | 'LEAVES' | 'UNDECIDED'

export interface PlanClass {
  /** Identifiant de la classe reprise, ou clé choisie par l'écran pour une classe ajoutée */
  key: string
  source: string | null
  name: string
  level: string
  capacity: number | null
  kept: boolean
}

export interface PlanPost {
  /** Clé de la classe */
  classroom: string
  section: LanguageSection
  teacher: string | null
}

export interface PlanPeriod {
  start_date: string
  end_date: string
}

/** Réponses aux questions, enregistrées même incomplètes. */
export interface PlanAnswers extends PlanPeriod {
  label: string
  keep_sequences: boolean
  sequences: PlanPeriod[]
  keep_classes: boolean
  classes: PlanClass[]
  keep_subjects: boolean
  keep_teachers: boolean
  posts: PlanPost[]
  keep_timetable: boolean
  fees: 'SAME' | 'RAISE' | 'LATER'
  raise_value: number
  raise_unit: 'PERCENT' | 'AMOUNT'
  /** Seulement les montants changés à la main */
  fee_amounts: { classroom: string; amount: number }[]
  shift_due_dates: boolean
  due_dates: string[]
  keep_debts: boolean
  promotion: 'NOW' | 'LATER'
  pass_average: number
  below: 'REPEAT' | 'DECIDE'
  spread: 'GROUPS' | 'BALANCE' | 'MANUAL'
  last_level: 'LEAVE' | 'DECIDE'
  unpaid: 'ENROLL' | 'HOLD'
  activate: boolean
}

export interface OutcomeCounts {
  admitted: number
  repeats: number
  leaves: number
  undecided: number
}

export interface SourceClass {
  id: string
  name: string
  /** `null` : pension pas fixée */
  fee_total: number | null
  installments_count: number
  fr_subjects: number
  en_subjects: number
  fr_lessons: number
  en_lessons: number
}

export interface YearPlanDto {
  id: string
  /** `null` tant que l'année n'est pas créée */
  year: string | null
  step: number
  source_label: string
  answers: PlanAnswers
  levels: { id: string; name: string }[]
  teachers: { id: string; name: string; section: LanguageSection }[]
  source_classes: SourceClass[]
  inactive_teachers: string[]
  debts: { students_count: number; amount: number }
  pupils: OutcomeCounts
  /** Ce qui empêche de créer l'année */
  blockers: { step: number; message: string }[]
}

export interface PlanRowDto {
  id: string
  label: string
  source_year: string
  year: string | null
  step: number
  /** Élèves pas encore réinscrits */
  waiting_count: number
  created_at: string
  updated_at: string
}

export interface PlanRowsDto {
  results: PlanRowDto[]
  years: { year: string; students_count: number }[]
}

export interface PlanPupilDto {
  student: string
  first_name: string
  last_name: string
  average: number | null
  sequences_count: number
  debt: number
  outcome: Outcome
  /** Clé de la classe suivante, vide si elle reste à choisir */
  target: string
  reason: string
  /** Décidé à la main, et non par les règles */
  is_custom: boolean
  is_enrolled: boolean
}

export interface PlanPupilsDto {
  label: string
  pass_average: number
  classrooms: { id: string; name: string; level: string; counts: OutcomeCounts }[]
  classroom: string | null
  targets: {
    key: string
    name: string
    level: string
    capacity: number | null
    pupils_count: number
  }[]
  counts: OutcomeCounts
  students: PlanPupilDto[]
}

export interface PupilDecisionInput {
  outcome: Outcome
  target: string
  reason: string
}

export interface YearCreatedDto {
  year: string
  label: string
  is_active: boolean
  skipped_lessons: number
}

export type EnrolledDto = OutcomeCounts & { enrolled: number }

export interface VacantPostDto {
  classroom: string
  classroom_name: string
  section: LanguageSection
  subjects_count: number
  lessons_count: number
}
