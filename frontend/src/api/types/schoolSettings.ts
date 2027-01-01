import type { PaymentMethod } from './payments'

export type GradeStep = 0.25 | 0.5 | 1

/** Un appel (ou un pointage) le matin et un l'après-midi, ou un par cours */
export type RollCallMode = 'HALF_DAY' | 'LESSON'

export interface AppreciationBand {
  /** Moyenne ou note minimale, sur 20 */
  min: number
  label: string
}

/** Réglages modifiables par la direction (docs/api-contracts/school-settings.md). */
export interface SchoolSettingsValues {
  address: string
  phone: string
  email: string
  head_name: string
  head_title: string
  /** Capacité proposée à la création d'une classe */
  default_class_capacity: number | null
  pass_threshold: number
  grade_step: GradeStep
  appreciation_bands: AppreciationBand[]
  accepted_payment_methods: PaymentMethod[]
  /** Jours laissés après l'échéance avant de compter un retard */
  overdue_grace_days: number
  receipt_footer: string
  parents_see_rank: boolean
  parents_see_class_average: boolean
  parents_can_write: boolean
  roll_call_mode: RollCallMode
  /** `HH:MM` */
  afternoon_starts_at: string
  /** Avant ce délai, l'élève compte comme présent */
  late_after_minutes: number
  /** Les enseignants pointent en scannant le QR de leur salle */
  check_in_enabled: boolean
  check_in_mode: RollCallMode
  /** Minutes avant le début du cours */
  check_in_opens_before: number
  /** Avant ce délai, l'enseignant est à l'heure */
  check_in_late_after: number
  /** Prévenir les parents à la fin de l'appel */
  absence_alerts: boolean
  /** Contrôles automatiques, offre Premium */
  check_missing_check_in: boolean
  check_missing_roll_call: boolean
  check_wrong_room: boolean
  check_left_during_day: boolean
  check_phone_clock: boolean
  check_repeated_absences: boolean
  /** Heures non justifiées dans la séquence */
  repeated_absence_hours: number
  /** Un vacataire arrivé plus tard : cours non compté, sauf décision de la direction */
  uncounted_after_minutes: number
  /** Proposer une retenue pour les cours non faits d'un permanent */
  suggest_deductions: boolean
}

export type SchoolSettingsInput = Partial<SchoolSettingsValues>

export interface SchoolSettingsDto extends SchoolSettingsValues {
  /** Gérés par la plateforme, en lecture seule ici */
  name: string
  city: string
  currency: string
  timezone: string
  /** L'offre comprend l'espace parent */
  parent_accounts_allowed: boolean
  updated_at: string
}

export type SchoolImageKind = 'logo' | 'stamp' | 'signature'

export interface SchoolImagesDto {
  logo_url: string | null
  stamp_url: string | null
  signature_url: string | null
  /** L'offre de l'école comprend le logo. */
  logo_allowed: boolean
}
