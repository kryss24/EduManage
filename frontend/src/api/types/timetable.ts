export interface PeriodDto {
  id: string
  name: string
  /** `HH:MM` */
  start_time: string
  end_time: string
  is_break: boolean
}

export interface RoomDto {
  id: string
  name: string
  capacity: number | null
  is_active: boolean
}

/** Salle de la liste des réglages */
export interface ListedRoomDto extends RoomDto {
  /** Nom de la classe qui y a le plus de cours */
  usual_classroom: string | null
}

export interface ScheduleSettingsDto {
  /** 1 : lundi, 7 : dimanche */
  school_days: number[]
  periods: PeriodDto[]
  rooms: ListedRoomDto[]
}

/** Seulement ce qui change ; sans `id`, une plage ou une salle est nouvelle */
export interface ScheduleSettingsInput {
  school_days?: number[]
  periods?: (Omit<PeriodDto, 'id'> & { id?: string })[]
  deleted_periods?: string[]
  rooms?: (Omit<RoomDto, 'id'> & { id?: string })[]
}

/** Cours de chaque semaine */
export interface TimetableEntryDto {
  id: string
  day: number
  period: string
  classroom: string
  classroom_name: string
  subject: string
  subject_name: string
  teacher: string
  teacher_name: string
  room: string | null
  room_name: string | null
}

export interface TimetableEntryInput {
  subject: string
  day: number
  period: string
  room: string | null
}

export type TimetableScopeKind = 'classroom' | 'teacher' | 'room'

export interface TimetableScope {
  kind: TimetableScopeKind
  id: string
}

export type LessonStatus = 'PLANNED' | 'CANCELLED' | 'REPLACED' | 'MOVED_AWAY' | 'MOVED_HERE'

/** Cours à une date précise */
export interface LessonDto {
  entry: string
  date: string
  period: string
  status: LessonStatus
  classroom_name: string
  subject_name: string
  teacher_name: string
  substitute_name: string | null
  room_name: string | null
  /** Cours déplacé : l'autre place, nouvelle ou d'origine */
  other_date: string | null
  other_time: string | null
}

export interface DirectionLessonDto extends LessonDto {
  change: string | null
  /** Lu par la direction seulement */
  reason: string
  changed_by_name: string | null
}

export interface TeacherLessonDto extends LessonDto {
  is_substitute: boolean
}

export interface WeekDto<L extends LessonDto = LessonDto> {
  monday: string
  school_days: number[]
  periods: PeriodDto[]
  lessons: L[]
}

export type LessonChangeInput = { entry: string; date: string; reason?: string } & (
  | { kind: 'CANCELLED' }
  | { kind: 'REPLACED'; substitute: string }
  | { kind: 'MOVED'; new_date: string; new_period: string; new_room?: string | null }
)
