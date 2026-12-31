import type { Doubt } from '../../api/types/attendance'
import type { ArrivalCorrectionDto, ArrivalStatus } from '../../api/types/checkIns'

export interface MockCheckInRecord {
  id: string
  school: string
  teacher: string
  date: string
  start_time: string
  end_time: string
  label: string
  expected_room: string
  status: ArrivalStatus
  arrived_at: string | null
  late_minutes: number
  other_room: string | null
  noted_reason: string | null
  doubt?: Doubt
}

export interface MockCheckIns {
  records: MockCheckInRecord[]
  corrections: (ArrivalCorrectionDto & { school: string })[]
  phones: Map<string, { name: string; linked_at: string }>
  /** Codes renouvelés ; les autres salles gardent leur premier code */
  codes: Map<string, { code: string; created_at: string }>
}
