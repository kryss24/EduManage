export type HourStatus = 'PENDING' | 'VALIDATED' | 'REJECTED' | 'NOT_COUNTED'

export type HourCause = '' | 'BEFORE_START' | 'NO_CHECK_IN' | 'ABSENT' | 'TOO_LATE' | 'NO_ROLL_CALL'

/** Un vacataire et son mois. */
export interface TeacherHoursDto {
  teacher: string
  name: string
  hourly_rate: number | null
  pending_minutes: number
  validated_minutes: number
  rejected_minutes: number
  uncounted_minutes: number
  validated_amount: number
  paid_at: string | null
}

export interface MonthHoursDto {
  month: string
  teachers: TeacherHoursDto[]
}

/** Ce que l'enseignant lit d'un de ses cours. */
export interface OwnHourDto {
  id: string
  date: string
  start_time: string
  end_time: string
  minutes: number
  subject_name: string
  classroom_name: string
  room_name: string
  status: HourStatus
  cause: HourCause
  cause_label: string
  reason: string
  is_paid: boolean
  /** Erreur sur un cours déjà payé, réglée avec un salaire suivant */
  correction: { minutes: number; reason: string; is_paid: boolean } | null
}

export interface HourDto extends OwnHourDto {
  /** `HH:MM`, vide sans arrivée */
  arrived_at: string
  late_minutes: number
  /** Salle scannée si ce n'était pas la bonne */
  wrong_room: string
  /** `HH:MM`, vide sans appel */
  roll_call_at: string
  decided_by: string | null
  decided_at: string | null
}

export interface TeacherMonthDto {
  month: string
  summary: TeacherHoursDto
  hours: HourDto[]
}

export interface OwnMonthDto {
  month: string
  /** Vide : pas de suivi des heures pour ce mois ou ce contrat */
  summary: TeacherHoursDto | null
  hours: OwnHourDto[]
}

export interface HourDecisionInput {
  hours: string[]
  status: Exclude<HourStatus, 'NOT_COUNTED'>
  /** Obligatoire pour un rejet */
  reason?: string
}

export interface StatementDto {
  teacher: string
  name: string
  monthly_salary: number | null
  planned_minutes: number
  missed_minutes: number
  late_minutes: number
  missed: {
    date: string
    start_time: string
    minutes: number
    subject_name: string
    classroom_name: string
    cause_label: string
  }[]
  late: { date: string; start_time: string; late_minutes: number }[]
  proposed: number
  /** Vide : à décider. 0 : rien à retenir */
  deduction: number | null
  deduction_reason: string
  is_paid: boolean
}

export interface MonthStatementsDto {
  month: string
  suggests_deductions: boolean
  teachers: StatementDto[]
}

export interface DeductionInput {
  month: string
  amount: number
  reason: string
}

export interface PaidLineDto {
  kind: 'HOURS' | 'LATE_HOURS' | 'CORRECTION' | 'SALARY' | 'DEDUCTION' | 'ADJUSTMENT'
  label: string
  minutes: number | null
  rate: number | null
  amount: number
}

export interface PayslipDto {
  month: string
  /** Le montant vient des heures validées : il ne se choisit pas */
  is_hourly: boolean
  lines: PaidLineDto[]
  total: number | null
  /** Plus de zéro : le paiement est refusé */
  pending_minutes: number
}
