/** Constats des contrôles automatiques (docs/api-contracts/checks.md). */
export type FindingKind =
  | 'MISSING_CHECK_IN'
  | 'MISSING_ROLL_CALL'
  | 'WRONG_ROOM'
  | 'LEFT_DURING_DAY'
  | 'PHONE_CLOCK'
  | 'REPEATED_ABSENCES'

export type FindingSubject = 'ROLL_CALL' | 'CHECK_IN' | 'ABSENCE'

export interface FindingDto {
  id: string
  kind: FindingKind
  /** Ce qui a été constaté, en une phrase */
  label: string
  /** `AAAA-MM-JJ` */
  day: string
  /** `HH:MM` */
  time: string | null
  /** Élève, sinon enseignant ; vide sans l'un */
  who: string
  student: string | null
  teacher: string | null
  classroom: string | null
  classroom_name: string | null
  comment: string
  closed_at: string | null
  /** Vide quand la situation s'est réglée d'elle-même */
  closed_by: string | null
}

export interface FindingDetailDto extends FindingDto {
  /** Ce qui a été noté, quand et par qui */
  lines: string[]
}

export interface FindingFilters {
  closed: boolean
  subject?: FindingSubject
  page: number
}

export interface FindingPageDto {
  count: number
  next: string | null
  previous: string | null
  results: FindingDto[]
  /** Tous les constats à traiter, quel que soit le filtre */
  open_count: number
}
