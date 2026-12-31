import type { PupilCardDto, RollCallSlotDto } from './attendance'
import type { ShiftDto } from './checkIns'

export interface PreviousCardDto {
  id: string
  created_at: string
  ended_on: string
  remark: string
  replaced_by: string | null
}

/** Carte d'un élève, lue par la direction (docs/api-contracts/badges.md). */
export interface CardStateDto {
  /** Faux : l'offre de l'école n'a pas le scan */
  active: boolean
  /** Vide : carte jamais imprimée cette année */
  current: { code: string; created_at: string; last_read_at: string | null } | null
  previous: PreviousCardDto[]
}

/** Ce que l'enseignant garde dans son téléphone pour sept jours. */
export interface OfflineWeekDto {
  server_time: string
  timezone: string
  until: string
  late_after_minutes: number
  /** Minutes avant le cours où l'appel s'ouvre */
  opens_before: number
  slots: RollCallSlotDto[]
  classrooms: { id: string; name: string; pupils: PupilCardDto[] }[]
  check_in: { active: boolean; opens_before: number; late_after: number; shifts: ShiftDto[] }
}
