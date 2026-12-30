import type {
  DirectionLessonDto,
  LessonDto,
  LessonStatus,
  TimetableEntryDto,
  TimetableScope,
  WeekDto,
} from '../api/types/timetable'
import { DAY_NAMES, addDays, mondayOf, weekday } from '../utils/week'
import { mockDb } from './db'
import type { MockTimetableChangeRecord, MockTimetableEntryRecord } from './seed/timetable'

const DEFAULT_DAYS = [1, 2, 3, 4, 5]

export const schoolDaysOf = (school: string) =>
  mockDb.timetable.schoolDays.get(school) ?? DEFAULT_DAYS

export const periodsOf = (school: string) =>
  mockDb.timetable.periods
    .filter((p) => p.school === school)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
    .map(({ id, name, start_time, end_time, is_break }) => ({
      id,
      name,
      start_time,
      end_time,
      is_break,
    }))

export const periodOf = (id: string) => mockDb.timetable.periods.find((p) => p.id === id)!

export function teacherName(id: string): string {
  const { first_name, last_name } = mockDb.teachers.find((t) => t.id === id)!
  return `${first_name} ${last_name}`
}

const roomName = (id: string | null) =>
  mockDb.timetable.rooms.find((r) => r.id === id)?.name ?? null

/** Le cours avec tous ses noms. */
export function describeEntry(entry: MockTimetableEntryRecord): TimetableEntryDto {
  const subject = mockDb.subjects.find((s) => s.id === entry.subject)!
  return {
    id: entry.id,
    day: entry.day,
    period: entry.period,
    classroom: subject.classroom,
    classroom_name: mockDb.classrooms.find((c) => c.id === subject.classroom)!.name,
    subject: subject.id,
    subject_name: subject.name,
    teacher: subject.teacher,
    teacher_name: teacherName(subject.teacher),
    room: entry.room,
    room_name: roomName(entry.room),
  }
}

/** Cours de l'école. Une matière supprimée emporte les siens. */
export const entriesOf = (school: string) =>
  mockDb.timetable.entries
    .filter((e) => e.school === school && mockDb.subjects.some((s) => s.id === e.subject))
    .map(describeEntry)

export interface Occupant {
  classroom: string
  classroom_name: string
  teacher: string
  room: string | null
}

/** Message et code du refus, ou `null` si la place est libre. */
export function clash(wanted: Occupant, others: Occupant[], when: string) {
  for (const other of others) {
    if (other.classroom === wanted.classroom) {
      return {
        detail: `La classe ${wanted.classroom_name} a déjà cours ${when}.`,
        code: 'classroom_busy',
      }
    }
    if (other.teacher === wanted.teacher) {
      return {
        detail: `${teacherName(wanted.teacher)} a déjà cours avec la classe ${other.classroom_name} ${when}.`,
        code: 'teacher_busy',
      }
    }
    if (wanted.room && other.room === wanted.room) {
      return {
        detail: `${roomName(wanted.room)} est déjà prise par la classe ${other.classroom_name} ${when}.`,
        code: 'room_busy',
      }
    }
  }
  return null
}

export function weeklyClash(
  school: string,
  { day, period }: { day: number; period: string },
  wanted: Occupant,
  exclude?: string,
) {
  const others = entriesOf(school).filter(
    (e) => e.day === day && e.period === period && e.id !== exclude,
  )
  const when = `le ${DAY_NAMES[day - 1]!.toLowerCase()} à ${periodOf(period).start_time}`
  return clash(wanted, others, when)
}

/** Place libre à une date, changements ponctuels compris. */
export function clashOn(
  school: string,
  date: string,
  period: string,
  wanted: Occupant,
  exclude?: string,
) {
  const { changes } = mockDb.timetable
  const others: Occupant[] = []
  for (const entry of entriesOf(school)) {
    if (entry.id === exclude) continue
    const own = changes.filter((c) => c.entry === entry.id)
    if (own.some((c) => c.new_date === date && c.new_period === period)) {
      const moved = own.find((c) => c.new_date === date && c.new_period === period)!
      others.push({ ...entry, room: moved.new_room ?? null })
    }
    if (entry.day !== weekday(date) || entry.period !== period) continue
    const change = own.find((c) => c.date === date)
    if (!change) others.push(entry)
    else if (change.kind === 'REPLACED') others.push({ ...entry, teacher: change.substitute! })
  }
  const [year, month, day] = date.split('-')
  const when = `le ${day}/${month}/${year} à ${periodOf(period).start_time}`
  return clash(wanted, others, when)
}

/** `seen` : ce que l'API montre ; le reste sert à filtrer. */
interface Lesson {
  seen: DirectionLessonDto
  classroom: string
  teacher: string
  substitute: string | null
  room: string | null
}

function toLesson(
  entry: TimetableEntryDto,
  place: { date: string; period: string; room: string | null },
  status: LessonStatus,
  change?: MockTimetableChangeRecord,
): Lesson {
  const other =
    status === 'MOVED_AWAY'
      ? { date: change!.new_date!, period: change!.new_period! }
      : status === 'MOVED_HERE'
        ? { date: change!.date, period: entry.period }
        : null
  const substitute = change?.substitute ?? null
  const seen: DirectionLessonDto = {
    entry: entry.id,
    date: place.date,
    period: place.period,
    status,
    classroom_name: entry.classroom_name,
    subject_name: entry.subject_name,
    teacher_name: entry.teacher_name,
    substitute_name: substitute && teacherName(substitute),
    room_name: roomName(place.room),
    other_date: other && other.date,
    other_time: other && periodOf(other.period).start_time,
    change: change?.id ?? null,
    reason: change?.reason ?? '',
    changed_by_name: change?.created_by_name ?? null,
  }
  return { seen, classroom: entry.classroom, teacher: entry.teacher, substitute, room: place.room }
}

function lessonsOf(entry: TimetableEntryDto, monday: string): Lesson[] {
  const changes = mockDb.timetable.changes.filter((c) => c.entry === entry.id)
  const date = addDays(monday, entry.day - 1)
  const own = changes.find((c) => c.date === date)
  const status = !own ? 'PLANNED' : own.kind === 'MOVED' ? 'MOVED_AWAY' : own.kind
  const arrived = changes.filter((c) => c.new_date && mondayOf(c.new_date) === monday)
  return [
    toLesson(entry, { date, period: entry.period, room: entry.room }, status, own),
    ...arrived.map((change) =>
      toLesson(
        entry,
        { date: change.new_date!, period: change.new_period!, room: change.new_room ?? null },
        'MOVED_HERE',
        change,
      ),
    ),
  ]
}

/**
 * Semaine de `date`. L'année de démonstration est passée : contrairement à l'API,
 * les cours sont montrés aussi en dehors d'elle. Sans vue choisie : toute l'école.
 */
export function weekOf(school: string, scope: TimetableScope | null, date: string) {
  const { kind, id } = scope ?? {}
  const monday = mondayOf(date)
  const lessons = entriesOf(school)
    .filter((entry) => kind !== 'classroom' || entry.classroom === id)
    .flatMap((entry) => lessonsOf(entry, monday))
    .filter(
      (l) =>
        (kind !== 'teacher' || l.teacher === id || l.substitute === id) &&
        (kind !== 'room' || l.room === id),
    )
    .sort(
      (a, b) =>
        a.seen.date.localeCompare(b.seen.date) ||
        periodOf(a.seen.period).start_time.localeCompare(periodOf(b.seen.period).start_time),
    )
  return { monday, school_days: schoolDaysOf(school), periods: periodsOf(school), lessons }
}

/** Ce que l'API donne à la direction. */
export function directionWeek(week: ReturnType<typeof weekOf>): WeekDto<DirectionLessonDto> {
  return { ...week, lessons: week.lessons.map((lesson) => lesson.seen) }
}

/** Sans la décision, que les parents et les enseignants ne voient pas. */
export function publicLesson({ seen }: Lesson): LessonDto {
  const lesson: LessonDto & Partial<DirectionLessonDto> = { ...seen }
  delete lesson.change
  delete lesson.reason
  delete lesson.changed_by_name
  return lesson
}
