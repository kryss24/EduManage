import type { HourCause } from '../api/types/payroll'
import { addDays, mondayOf, toIsoDate, weekday } from '../utils/week'
import { attendance } from './attendance'
import { checkIns, inMinutes, lateMinutes } from './checkIns'
import { mockDb } from './db'
import { getMockSchoolSettings } from './schoolSettings'
import { periodOf, weekOf } from './timetable'

export interface MonthLesson {
  teacher: string
  classroom: string
  date: string
  start_time: string
  end_time: string
  minutes: number
  subject_name: string
  classroom_name: string
  room_name: string
}

export interface Evidence {
  arrived_at: string
  late_minutes: number
  wrong_room: string
  roll_call_at: string
  isAbsent: boolean
}

const lastDayOf = (month: string) => {
  const [year, index] = month.split('-').map(Number) as [number, number]
  return toIsoDate(new Date(year, index, 0))
}

/** Cours à donner dans le mois, sans les annulés ni les places quittées. */
export function lessonsOfMonth(school: string, month: string): MonthLesson[] {
  const [first, last] = [`${month}-01`, lastDayOf(month)]
  const lessons: MonthLesson[] = []
  for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) {
    for (const { seen, teacher, substitute, classroom } of weekOf(school, null, monday).lessons) {
      if (seen.date < first || seen.date > last) continue
      if (seen.status === 'CANCELLED' || seen.status === 'MOVED_AWAY') continue
      const { start_time, end_time } = periodOf(seen.period)
      lessons.push({
        teacher: substitute ?? teacher,
        classroom,
        date: seen.date,
        start_time,
        end_time,
        minutes: inMinutes(end_time) - inMinutes(start_time),
        subject_name: seen.subject_name,
        classroom_name: seen.classroom_name,
        room_name: seen.room_name ?? '',
      })
    }
  }
  return lessons
}

export function isOver({ date, end_time }: MonthLesson): boolean {
  const now = new Date()
  return `${date} ${end_time}` <= `${toIsoDate(now)} ${now.toTimeString().slice(0, 5)}`
}

const covers = (row: { date: string; start_time: string; end_time: string }, lesson: MonthLesson) =>
  row.date === lesson.date && row.start_time < lesson.end_time && lesson.start_time < row.end_time

const plus = (time: string, minutes: number) => {
  const total = inMinutes(time) + minutes
  return [Math.floor(total / 60), total % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

/** Premier jour connu du pointage et de l'appel de démonstration ; avant, tout est inventé. */
const firstDay = (rows: { date: string }[]) =>
  rows.reduce((first, { date }) => (date < first ? date : first), '9999')

/** Ce que disent le pointage et l'appel, comme dans la page Absences. */
export function evidenceReader(school: string) {
  const arrivals = checkIns().records.filter((row) => row.school === school)
  const calls = attendance().rollCalls.filter((row) => row.school === school)
  const known = { arrivals: firstDay(arrivals), calls: firstDay(calls) }
  const order = new Map(
    mockDb.teachers.filter((t) => t.school === school).map(({ id }, index) => [id, index]),
  )

  function arrivalOf(lesson: MonthLesson): Omit<Evidence, 'roll_call_at'> {
    const nothing = { arrived_at: '', late_minutes: 0, wrong_room: '', isAbsent: false }
    if (lesson.date >= known.arrivals) {
      const row = arrivals.find((r) => r.teacher === lesson.teacher && covers(r, lesson))
      if (!row) return nothing
      return {
        arrived_at: row.arrived_at ?? '',
        late_minutes: row.start_time === lesson.start_time ? row.late_minutes : 0,
        wrong_room: row.other_room ?? '',
        isAbsent: row.status === 'ABSENT',
      }
    }
    const index = (order.get(lesson.teacher) ?? 0) * 4 + Number(lesson.date.slice(8))
    if (index % 23 === 9) return nothing
    const isMorning = lesson.start_time < '12:00'
    const start = isMorning ? '07:30' : '13:00'
    const arrived_at = plus(start, isMorning && index % 11 === 5 ? 22 : -6)
    const isFirst = lesson.start_time === start
    return {
      ...nothing,
      arrived_at,
      late_minutes: isFirst ? lateMinutes(school, start, arrived_at) : 0,
    }
  }

  function rollCallOf(lesson: MonthLesson): string {
    if (lesson.date >= known.calls) {
      const call = calls.find((r) => r.classroom === lesson.classroom && covers(r, lesson))
      return call ? new Date(call.done_at).toTimeString().slice(0, 5) : ''
    }
    const isForgotten = lesson.classroom_name === 'CE2' && weekday(lesson.date) === 4
    if (isForgotten && Number(lesson.date.slice(8)) <= 7) return ''
    return lesson.start_time < '12:00' ? '07:41' : '13:08'
  }

  return (lesson: MonthLesson): Evidence => ({
    ...arrivalOf(lesson),
    roll_call_at: rollCallOf(lesson),
  })
}

/** Ce qui empêche de compter le cours ; sans limite, seule compte la fin du cours. */
export function arrivalProblem(
  lesson: MonthLesson,
  { arrived_at, isAbsent }: Evidence,
  limit = Infinity,
): HourCause {
  if (isAbsent) return 'ABSENT'
  if (!arrived_at) return 'NO_CHECK_IN'
  const late = inMinutes(arrived_at) - inMinutes(lesson.start_time)
  return arrived_at >= lesson.end_time || late > limit ? 'TOO_LATE' : ''
}

export function hourCause(school: string, lesson: MonthLesson, evidence: Evidence): HourCause {
  const limit = getMockSchoolSettings(school).uncounted_after_minutes
  return arrivalProblem(lesson, evidence, limit) || (evidence.roll_call_at ? '' : 'NO_ROLL_CALL')
}
