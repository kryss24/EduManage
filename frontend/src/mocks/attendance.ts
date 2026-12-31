import type {
  AbsenceDto,
  AbsenceState,
  ChildAbsenceDto,
  PupilNameDto,
  RollCallSlotDto,
} from '../api/types/attendance'
import { toIsoDate } from '../utils/week'
import { mockDb } from './db'
import { seedAttendance } from './attendanceDemo'
import { getMockSchoolSettings } from './schoolSettings'
import type { MockAbsenceRecord, MockAttendance, MockRollCallRecord } from './seed/attendance'
import { periodOf, teacherName, weekOf } from './timetable'

/** Les appels de démonstration suivent la date du jour : ils sont créés au premier usage. */
export const attendance = (): MockAttendance => (mockDb.attendance ??= seedAttendance())

export interface Slot {
  classroom: string
  date: string
  start_time: string
  end_time: string
  label: string
  minutes: number
  /** Fiches des enseignants, remplaçant compris */
  teachers: string[]
  rollCall: MockRollCallRecord | null
}

const inMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Un appel par cours, ou un le matin et un l'après-midi, selon l'école. */
export function expectedSlots(school: string, date: string): Slot[] {
  const settings = getMockSchoolSettings(school)
  const slots = new Map<string, Slot>()
  for (const lesson of weekOf(school, null, date).lessons) {
    const { seen, classroom } = lesson
    if (seen.date !== date || seen.status === 'CANCELLED' || seen.status === 'MOVED_AWAY') continue
    const { start_time, end_time } = periodOf(seen.period)
    const isAfternoon = start_time >= settings.afternoon_starts_at
    const isHalfDay = settings.roll_call_mode === 'HALF_DAY'
    const key = isHalfDay ? `${classroom}-${isAfternoon}` : `${classroom}-${start_time}`
    const slot = slots.get(key) ?? {
      classroom,
      date,
      start_time,
      end_time,
      label: !isHalfDay ? seen.subject_name : isAfternoon ? 'Après-midi' : 'Matin',
      minutes: 0,
      teachers: [],
      rollCall: null,
    }
    slot.end_time = end_time
    slot.minutes += inMinutes(end_time) - inMinutes(start_time)
    const teacher = lesson.substitute ?? lesson.teacher
    if (!slot.teachers.includes(teacher)) slot.teachers.push(teacher)
    slots.set(key, slot)
  }
  return [...slots.values()]
}

const overlaps = (a: Slot, b: MockRollCallRecord) =>
  a.classroom === b.classroom && a.start_time < b.end_time && b.start_time < a.end_time

const className = (id: string) => mockDb.classrooms.find((c) => c.id === id)!.name

/** Appels terminés, puis ceux qui restent : un cours déjà couvert n'est pas demandé deux fois. */
export function slotsOfDay(school: string, date: string): Slot[] {
  const expected = expectedSlots(school, date)
  const done = attendance().rollCalls.filter((r) => r.school === school && r.date === date)
  return [
    ...done.map((rollCall) => ({
      ...rollCall,
      teachers: [
        ...new Set(expected.filter((s) => overlaps(s, rollCall)).flatMap((s) => s.teachers)),
      ],
      rollCall,
    })),
    ...expected.filter((slot) => !done.some((rollCall) => overlaps(slot, rollCall))),
  ].sort(
    (a, b) =>
      a.start_time.localeCompare(b.start_time) ||
      className(a.classroom).localeCompare(className(b.classroom)),
  )
}

/** L'appel s'ouvre avec le pointage, quand l'école l'utilise. */
export function hasStarted({ classroom, date, start_time }: Slot | MockRollCallRecord): boolean {
  const school = mockDb.classrooms.find((c) => c.id === classroom)!.school
  const { check_in_enabled, check_in_opens_before } = getMockSchoolSettings(school)
  const now = new Date(Date.now() + (check_in_enabled ? check_in_opens_before * 60_000 : 0))
  return `${date} ${start_time}` <= `${toIsoDate(now)} ${now.toTimeString().slice(0, 5)}`
}

export const describeSlot = (slot: Slot): RollCallSlotDto => ({
  id: slot.rollCall?.id ?? null,
  classroom: { id: slot.classroom, name: className(slot.classroom) },
  date: slot.date,
  start_time: slot.start_time,
  end_time: slot.end_time,
  label: slot.label,
  teachers: slot.teachers.map(teacherName),
  started: hasStarted(slot),
  done_at: slot.rollCall?.done_at ?? null,
  done_by: slot.rollCall?.done_by_name ?? null,
  doubt: slot.rollCall?.doubt ?? null,
  without_card: Object.values(slot.rollCall?.readings ?? {}).filter((at) => at === null).length,
})

export function pupilName(id: string): PupilNameDto {
  const { first_name, last_name } = mockDb.students.find((s) => s.id === id)!
  return { id, first_name, last_name }
}

export const pupilsOf = (classroom: string): PupilNameDto[] =>
  mockDb.enrollments
    .filter((e) => e.classroom === classroom)
    .map((e) => pupilName(e.student))
    .sort(
      (a, b) =>
        a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name),
    )

/** Un motif accepté l'emporte sur un motif en attente, puis refusé. */
function stateOn(student: string, date: string): { state: AbsenceState; reason: string | null } {
  const covering = attendance().justifications.filter(
    (j) => j.student === student && j.start_date <= date && date <= j.end_date,
  )
  const accepted = covering.filter((j) => j.status === 'ACCEPTED').at(-1)
  if (accepted) return { state: 'ACCEPTED', reason: accepted.reason }
  const state = (['PENDING', 'REFUSED'] as const).find((status) =>
    covering.some((j) => j.status === status),
  )
  return { state: state ?? 'TO_JUSTIFY', reason: null }
}

export function describeAbsence(row: MockAbsenceRecord): AbsenceDto & { minutes: number } {
  const call = attendance().rollCalls.find((r) => r.id === row.roll_call)!
  return {
    id: row.id,
    student: pupilName(row.student),
    classroom: { id: call.classroom, name: className(call.classroom) },
    date: call.date,
    start_time: call.start_time,
    end_time: call.end_time,
    label: call.label,
    status: row.status,
    late_minutes: row.late_minutes,
    minutes: call.minutes,
    ...stateOn(row.student, call.date),
  }
}

/** Ce que voit le parent : ni l'élève, ni la classe. */
export const ownAbsence = (row: ChildAbsenceDto): ChildAbsenceDto => ({
  id: row.id,
  date: row.date,
  start_time: row.start_time,
  end_time: row.end_time,
  label: row.label,
  status: row.status,
  late_minutes: row.late_minutes,
  state: row.state,
  reason: row.reason,
})

/** Absences et retards de l'école, du plus récent au plus ancien. */
export function absencesOf(school: string) {
  const { rollCalls, absences } = attendance()
  const own = new Set(rollCalls.filter((r) => r.school === school).map((r) => r.id))
  return absences
    .filter((row) => own.has(row.roll_call))
    .map(describeAbsence)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        a.start_time.localeCompare(b.start_time) ||
        a.classroom.name.localeCompare(b.classroom.name) ||
        a.student.last_name.localeCompare(b.student.last_name),
    )
}
