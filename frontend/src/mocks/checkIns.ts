import type { ShiftDto, ShiftState } from '../api/types/checkIns'
import { addDays, toIsoDate } from '../utils/week'
import { seedCheckIns } from './checkInsDemo'
import { mockDb } from './db'
import { getMockSchoolSettings } from './schoolSettings'
import type { MockCheckInRecord, MockCheckIns } from './seed/checkIns'
import { periodOf, teacherName, weekOf } from './timetable'

/** Comme les appels, les arrivées de démonstration suivent la date du jour. */
export const checkIns = (): MockCheckIns => (mockDb.checkIns ??= seedCheckIns())

export interface MockLesson {
  subject: string
  classroom: string
  classroom_name: string
  start_time: string
  end_time: string
  room: string | null
  room_name: string
}

export interface Shift {
  teacher: string
  date: string
  start_time: string
  end_time: string
  label: string
  lessons: MockLesson[]
  record: MockCheckInRecord | null
}

export const inMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
export const timeNow = () => new Date().toTimeString().slice(0, 5)
const nowIn = (minutes: number) => {
  const moment = new Date(Date.now() + minutes * 60_000)
  return `${toIsoDate(moment)} ${moment.toTimeString().slice(0, 5)}`
}

/** Une arrivée par cours, ou une par demi-journée, selon l'école. */
export function expectedShifts(school: string, date: string): Shift[] {
  const settings = getMockSchoolSettings(school)
  if (!settings.check_in_enabled) return []
  const shifts = new Map<string, Shift>()
  for (const lesson of weekOf(school, null, date).lessons) {
    const { seen } = lesson
    if (seen.date !== date || seen.status === 'CANCELLED' || seen.status === 'MOVED_AWAY') continue
    const { start_time, end_time } = periodOf(seen.period)
    const teacher = lesson.substitute ?? lesson.teacher
    const isAfternoon = start_time >= settings.afternoon_starts_at
    const isHalfDay = settings.check_in_mode === 'HALF_DAY'
    const key = `${teacher}-${isHalfDay ? isAfternoon : start_time}`
    const shift = shifts.get(key) ?? {
      teacher,
      date,
      start_time,
      end_time,
      label: isHalfDay ? (isAfternoon ? 'Après-midi' : 'Matin') : seen.subject_name,
      lessons: [],
      record: null,
    }
    shift.end_time = end_time
    shift.lessons.push({
      subject: seen.subject_name,
      classroom: lesson.classroom,
      classroom_name: seen.classroom_name,
      start_time,
      end_time,
      room: lesson.room,
      room_name: seen.room_name ?? '',
    })
    shifts.set(key, shift)
  }
  return [...shifts.values()]
}

/** Arrivées notées, puis celles qui manquent encore. */
export function shiftsOfDay(school: string, date: string): Shift[] {
  const expected = expectedShifts(school, date)
  const overlaps = (a: Shift, b: MockCheckInRecord) =>
    a.teacher === b.teacher && a.start_time < b.end_time && b.start_time < a.end_time
  const noted = getMockSchoolSettings(school).check_in_enabled
    ? checkIns().records.filter((r) => r.school === school && r.date === date)
    : []
  return [
    ...noted.map((record) => ({
      ...record,
      lessons: expected.filter((s) => overlaps(s, record)).flatMap((s) => s.lessons),
      record,
    })),
    ...expected.filter((shift) => !noted.some((record) => overlaps(shift, record))),
  ].sort(
    (a, b) =>
      a.start_time.localeCompare(b.start_time) ||
      teacherName(a.teacher).localeCompare(teacherName(b.teacher)),
  )
}

export function stateOf(school: string, { record, date, start_time }: Shift): ShiftState {
  if (record) {
    if (record.status === 'ABSENT') return 'ABSENT'
    return record.late_minutes ? 'LATE' : 'ON_TIME'
  }
  const limit = nowIn(-getMockSchoolSettings(school).check_in_late_after)
  return `${date} ${start_time}` <= limit ? 'MISSING' : 'WAITING'
}

export const isOpen = (school: string, { date, start_time }: Shift) =>
  `${date} ${start_time}` <= nowIn(getMockSchoolSettings(school).check_in_opens_before)

export function describeShift(school: string, shift: Shift): ShiftDto {
  const { record } = shift
  return {
    teacher: { id: shift.teacher, name: teacherName(shift.teacher) },
    date: shift.date,
    start_time: shift.start_time,
    end_time: shift.end_time,
    label: shift.label,
    expected_room: record?.expected_room ?? shift.lessons[0]?.room_name ?? '',
    state: stateOf(school, shift),
    arrived_at: record?.arrived_at ?? null,
    late_minutes: record?.late_minutes ?? 0,
    other_room: record?.other_room ?? null,
    noted_reason: record?.noted_reason ?? null,
    doubt: record?.doubt ?? null,
  }
}

/** Le cours commencé, sinon le premier. */
export const lessonNow = ({ lessons }: Shift, time = timeNow()) =>
  lessons.filter((l) => l.start_time <= time).at(-1) ?? lessons[0]

/** Sous le délai choisi par la direction, l'enseignant est à l'heure. */
export function lateMinutes(school: string, start: string, arrived: string): number {
  const late = inMinutes(arrived) - inMinutes(start)
  return late >= getMockSchoolSettings(school).check_in_late_after ? late : 0
}

export function newRecord(
  school: string,
  shift: Shift,
  fields: Partial<MockCheckInRecord>,
): MockCheckInRecord {
  return {
    id: crypto.randomUUID(),
    school,
    teacher: shift.teacher,
    date: shift.date,
    start_time: shift.start_time,
    end_time: shift.end_time,
    label: shift.label,
    expected_room: lessonNow(shift)?.room_name ?? '',
    status: 'PRESENT',
    arrived_at: null,
    late_minutes: 0,
    other_room: null,
    noted_reason: null,
    ...fields,
  }
}

/** Arrivées passées d'un enseignant, de la plus récente à la plus ancienne. */
export function pastShifts(school: string, teacher: string, first: string): ShiftDto[] {
  const rows: ShiftDto[] = []
  for (let day = first; day <= toIsoDate(new Date()); day = addDays(day, 1)) {
    const own = shiftsOfDay(school, day).filter((shift) => shift.teacher === teacher)
    rows.push(...own.map((shift) => describeShift(school, shift)))
  }
  return rows.filter((row) => row.state !== 'WAITING').reverse()
}
