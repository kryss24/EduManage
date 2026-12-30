import { apiFetch } from '../client'
import type {
  DirectionLessonDto,
  LessonChangeInput,
  LessonDto,
  PeriodDto,
  PeriodInput,
  RoomDto,
  RoomInput,
  ScheduleSettingsDto,
  TeacherLessonDto,
  TimetableEntryDto,
  TimetableEntryInput,
  TimetableScope,
  WeekDto,
} from '../types/timetable'

const BASE = '/timetable/'

/** Crée sans identifiant, modifie avec. */
const save = <T>(path: string, id: string | undefined, body: object) =>
  apiFetch<T>(`${BASE}${path}/${id ? `${id}/` : ''}`, { method: id ? 'PATCH' : 'POST', body })

const remove = (path: string) => (id: string) =>
  apiFetch<void>(`${BASE}${path}/${id}/`, { method: 'DELETE' })

const withDate = (date?: string) => (date ? `?${new URLSearchParams({ date })}` : '')

export const getScheduleSettings = () => apiFetch<ScheduleSettingsDto>(`${BASE}settings/`)

export const updateSchoolDays = (school_days: number[]) =>
  apiFetch<ScheduleSettingsDto>(`${BASE}settings/`, { method: 'PATCH', body: { school_days } })

export const savePeriod = ({ id, ...body }: PeriodInput & { id?: string }) =>
  save<PeriodDto>('periods', id, body)

export const deletePeriod = remove('periods')

export const saveRoom = ({
  id,
  ...body
}: Partial<RoomInput> & { id?: string; is_active?: boolean }) =>
  save<RoomDto>('rooms', id, body)

export async function listEntries({ kind, id }: TimetableScope): Promise<TimetableEntryDto[]> {
  const params = new URLSearchParams({ [kind]: id })
  const { results } = await apiFetch<{ results: TimetableEntryDto[] }>(`${BASE}entries/?${params}`)
  return results
}

export const createEntry = (body: TimetableEntryInput) =>
  save<TimetableEntryDto>('entries', undefined, body)

export const updateEntry = ({ id, ...body }: { id: string; subject: string; room: string | null }) =>
  save<TimetableEntryDto>('entries', id, body)

export const deleteEntry = remove('entries')

/** Semaine qui contient `date`. */
export function getWeek({ kind, id }: TimetableScope, date: string) {
  const params = new URLSearchParams({ [kind]: id, date })
  return apiFetch<WeekDto<DirectionLessonDto>>(`${BASE}week/?${params}`)
}

export const changeLesson = (body: LessonChangeInput) => save<void>('changes', undefined, body)

export const undoLessonChange = remove('changes')

export const getMyWeek = (date?: string) =>
  apiFetch<WeekDto<TeacherLessonDto>>(`${BASE}mine/${withDate(date)}`)

export const getChildWeek = (student: string, date?: string) =>
  apiFetch<WeekDto<LessonDto>>(`/parent/children/${student}/timetable/${withDate(date)}`)
