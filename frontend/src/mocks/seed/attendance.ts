import type { Doubt, MarkStatus, ReasonStatus } from '../../api/types/attendance'

/** Appel terminé. */
export interface MockRollCallRecord {
  id: string
  school: string
  classroom: string
  date: string
  start_time: string
  end_time: string
  label: string
  minutes: number
  done_at: string
  done_by: string
  done_by_name: string
  /** Clé du téléphone : un second envoi rend la même réponse */
  key?: string
  doubt?: Doubt
  /** `{élève: heure du scan}` ; `null` : venu sans sa carte */
  readings?: Record<string, string | null>
}

export interface MockAbsenceRecord {
  id: string
  roll_call: string
  student: string
  status: Exclude<MarkStatus, 'PRESENT'>
  late_minutes: number
}

export interface MockCorrectionRecord {
  id: string
  roll_call: string
  student: string
  old_status: MarkStatus
  old_minutes: number
  new_status: MarkStatus
  new_minutes: number
  reason: string
  corrected_by: string
  created_at: string
}

export interface MockJustificationRecord {
  id: string
  school: string
  student: string
  start_date: string
  end_date: string
  reason: string
  status: ReasonStatus
  answer: string
  from_parent: boolean
  created_by: string
  created_at: string
  /** Adresse `data:` de la photo */
  proof: string | null
}

export interface MockAttendance {
  rollCalls: MockRollCallRecord[]
  absences: MockAbsenceRecord[]
  corrections: MockCorrectionRecord[]
  justifications: MockJustificationRecord[]
}
