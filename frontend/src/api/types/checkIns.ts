import type { Doubt, PhoneTime, RollCallTarget } from './attendance'

/** À l'heure, en retard, absent, pas de pointage, ou pas encore attendu */
export type ShiftState = 'ON_TIME' | 'LATE' | 'ABSENT' | 'MISSING' | 'WAITING'
export type ArrivalStatus = 'PRESENT' | 'ABSENT'

/** Une arrivée attendue : une demi-journée ou un cours, selon l'école (docs/api-contracts/check-ins.md). */
export interface ShiftDto {
  teacher: { id: string; name: string }
  date: string
  start_time: string
  end_time: string
  /** « Matin », « Après-midi » ou la matière */
  label: string
  expected_room: string
  state: ShiftState
  arrived_at: string | null
  late_minutes: number
  /** Salle scannée quand ce n'est pas la salle prévue */
  other_room: string | null
  /** Motif de la direction quand elle a noté l'arrivée elle-même */
  noted_reason: string | null
  doubt: Doubt | null
}

export interface CheckInInput {
  code: string
  /** Seulement si scanné sans réseau */
  phone_time?: PhoneTime
}

export interface MyCheckInDto {
  active: boolean
  /** Le pointage de `next` est ouvert */
  open: boolean
  next: ShiftDto | null
  lesson: {
    subject: string
    classroom: string
    start_time: string
    end_time: string
    room: string | null
  } | null
  /** Appel qui reste à faire dans cette classe */
  roll_call:
    | (Omit<RollCallTarget, 'classroom'> & { classroom: { id: string; name: string } })
    | null
  week: ShiftDto[]
}

export interface ArrivalCorrectionDto {
  id: string
  teacher: string
  date: string
  start_time: string
  /** Vide quand il n'y avait pas de pointage */
  old_status: ArrivalStatus | ''
  old_time: string | null
  new_status: ArrivalStatus
  new_time: string | null
  reason: string
  corrected_by: string
  created_at: string
}

export interface ArrivalsDto {
  active: boolean
  date: string
  results: ShiftDto[]
  corrections: ArrivalCorrectionDto[]
}

export interface ArrivalInput {
  teacher: string
  date: string
  start_time: string
  status: ArrivalStatus
  arrived_at?: string
  reason: string
}

export interface TeacherArrivalsDto {
  active: boolean
  /** `AAAA-MM` */
  month: string
  phone: { name: string; linked_at: string } | null
  results: ShiftDto[]
}

export interface RoomCodeDto {
  id: string
  name: string
  usual_classroom: string | null
  /** Contenu du QR */
  code: string
  created_at: string
}
