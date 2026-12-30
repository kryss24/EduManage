export type HonorPeriodKey =
  | 'S1'
  | 'S2'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'T1'
  | 'T2'
  | 'T3'
  | 'AN'

export type HonorRollFrequency = 'SEQUENCE' | 'TRIMESTER' | 'YEAR'

export interface HonorRollEntryDto {
  student: string
  first_name: string
  last_name: string
  matricule: string
  photo_url: string | null
  average: number
  /** Rang dans toute la classe */
  rank: number
}

export interface RemovedPupilDto extends HonorRollEntryDto {
  /** Visible par la direction seulement */
  reason: string
  removed_at: string
  removed_by_name: string
}

export interface HonorRollDto {
  classroom: string
  classroom_name: string
  academic_year_label: string
  periods: { key: HonorPeriodKey; label: string; is_complete: boolean }[]
  period: HonorPeriodKey
  period_label: string
  /** `WAITING` : notes à publier. `NOT_CREATED` : la direction doit créer la liste. */
  status: 'WAITING' | 'NOT_CREATED' | 'READY'
  missing_sequences: number[]
  /** Celle de cette liste */
  min_average: number
  /** Celle des réglages du moment */
  current_min_average: number
  class_size: number
  entries: HonorRollEntryDto[]
  removed: RemovedPupilDto[]
}

export interface HonorRollTarget {
  classroom: string
  period: HonorPeriodKey
}

export interface ClassMinimumDto {
  id: string
  name: string
  /** `null` : la moyenne minimale de l'école */
  min_average: number | null
}

export interface HonorRollSettingsDto {
  frequency: HonorRollFrequency
  min_average: number
  classrooms: ClassMinimumDto[]
}

export interface HonorRollSettingsInput {
  frequency?: HonorRollFrequency
  min_average?: number
  /** Seulement les classes qui changent */
  classrooms?: Pick<ClassMinimumDto, 'id' | 'min_average'>[]
}

/** Ce que voit un parent : un retrait n'y laisse aucune trace. */
export interface ChildHonorRollDto {
  period: HonorPeriodKey
  period_label: string
  sequence_numbers: number[]
  academic_year: string
  academic_year_label: string
  classroom_name: string
  average: number
}
