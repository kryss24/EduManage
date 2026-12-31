export type MarkStatus = 'PRESENT' | 'ABSENT' | 'LATE'
export type ReasonStatus = 'PENDING' | 'ACCEPTED' | 'REFUSED'
export type AbsenceState = 'TO_JUSTIFY' | ReasonStatus

/** Fait sans réseau : horloge du téléphone à vérifier, ou envoyé plus de 48 h après. */
export type Doubt = 'CLOCK' | 'LATE'

export interface PupilNameDto {
  id: string
  first_name: string
  last_name: string
}

/** Un appel fait (`id` rempli) ou à faire. */
export interface RollCallSlotDto {
  id: string | null
  classroom: { id: string; name: string }
  date: string
  /** `HH:MM` */
  start_time: string
  end_time: string
  /** Matière, ou « Matin » et « Après-midi » selon le réglage de l'école */
  label: string
  teachers: string[]
  started: boolean
  done_at: string | null
  done_by: string | null
  doubt: Doubt | null
  /** Élèves venus sans leur carte */
  without_card: number
}

export interface RollCallDayDto {
  date: string
  results: RollCallSlotDto[]
}

/** `card_code` : contenu du QR de sa carte en service, s'il en a une. */
export interface PupilCardDto extends PupilNameDto {
  photo_url: string | null
  card_code: string | null
}

export interface PupilMarkDto extends PupilCardDto {
  status: MarkStatus
  late_minutes: number
  /** Heure du scan de sa carte */
  read_at: string | null
  without_card: boolean
}

export interface RollCallCorrectionDto {
  id: string
  student: PupilNameDto
  old_status: MarkStatus
  old_minutes: number
  new_status: MarkStatus
  new_minutes: number
  reason: string
  corrected_by: string
  created_at: string
}

export interface RollCallSheetDto {
  slot: RollCallSlotDto
  late_after_minutes: number
  server_time: string
  pupils: PupilMarkDto[]
  /** Rempli pour la direction seulement */
  corrections: RollCallCorrectionDto[]
}

export interface RollCallTarget {
  classroom: string
  date: string
  start_time: string
}

export interface MarkInput {
  student: string
  status: MarkStatus
  late_minutes?: number
}

export interface CardScan {
  code: string
  at: string
}

/** Heure du geste et heure de l'envoi, sur la même horloge. */
export interface PhoneTime {
  at: string
  sent_at: string
}

export interface RollCallInput extends RollCallTarget {
  marks: MarkInput[]
  scans?: CardScan[]
  without_card?: string[]
  phone_time?: PhoneTime
}

export interface ChildAbsenceDto {
  id: string
  date: string
  start_time: string
  end_time: string
  label: string
  status: Exclude<MarkStatus, 'PRESENT'>
  late_minutes: number
  state: AbsenceState
  /** Motif accepté */
  reason: string | null
}

export interface AbsenceDto extends ChildAbsenceDto {
  student: PupilNameDto
  classroom: { id: string; name: string }
}

export interface ChildReasonDto {
  id: string
  start_date: string
  end_date: string
  reason: string
  status: ReasonStatus
  answer: string
  has_proof: boolean
}

export interface JustificationDto extends ChildReasonDto {
  student: PupilNameDto
  from_parent: boolean
  created_by: string
  created_at: string
}

export interface ReasonInput {
  start_date: string
  end_date: string
  reason: string
  proof?: File | null
}

export interface ChildAttendanceDto {
  sequence: number | null
  /** Faux : aucun appel n'a été fait pendant la séquence */
  tracked: boolean
  absent_minutes: number
  unjustified_minutes: number
  late_count: number
  /** L'offre de l'école permet au parent d'écrire */
  can_send_reason: boolean
  absences: ChildAbsenceDto[]
  reasons: ChildReasonDto[]
}
