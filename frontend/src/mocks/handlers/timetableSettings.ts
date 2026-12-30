import { HttpResponse } from 'msw'
import type { ScheduleSettingsInput } from '../../api/types/timetable'
import { DAY_NAMES } from '../../utils/week'
import { mockDb } from '../db'
import type { MockPeriodRecord, MockRoomRecord } from '../seed/timetable'
import { entriesOf, periodsOf, schoolDaysOf } from '../timetable'
import { direction, refuse, type Context } from './timetable'

const badRequest = (detail: string, code: string) =>
  HttpResponse.json({ detail, code }, { status: 400 })

const settingsOf = (school: string) => ({
  school_days: schoolDaysOf(school),
  periods: periodsOf(school),
  rooms: mockDb.timetable.rooms
    .filter((r) => r.school === school)
    .map(({ id, name, capacity, is_active }) => ({
      id,
      name,
      capacity,
      is_active,
      usual_classroom: usualClassroom(school, id),
    })),
})

function usualClassroom(school: string, room: string): string | null {
  const counts = new Map<string, number>()
  for (const entry of entriesOf(school)) {
    if (entry.room !== room) continue
    counts.set(entry.classroom_name, (counts.get(entry.classroom_name) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

const isUsed = (period: string) =>
  mockDb.timetable.entries.some((e) => e.period === period) ||
  mockDb.timetable.changes.some((c) => c.new_period === period)

const hours = (p: MockPeriodRecord) => `${p.start_time} - ${p.end_time}`

/** Remplace les lignes modifiées et ajoute les nouvelles. */
function merge<T extends { id: string; school: string }>(
  list: T[],
  school: string,
  rows: (Omit<T, 'id' | 'school'> & { id?: string })[] = [],
): T[] {
  const changed = rows.map((row) => ({ ...row, id: row.id ?? crypto.randomUUID(), school }) as T)
  const kept = list.map((item) => changed.find((row) => row.id === item.id) ?? item)
  return [...kept, ...changed.filter((row) => !list.some((item) => item.id === row.id))]
}

function periodsRefusal(before: MockPeriodRecord[], after: MockPeriodRecord[]) {
  const lost = before.find((p) => isUsed(p.id) && !after.some((next) => next.id === p.id))
  if (lost) {
    return refuse(
      `Des cours sont placés sur « ${lost.name} » : retirez-les d'abord.`,
      'period_has_lessons',
    )
  }
  const paused = before.find(
    (p) => !p.is_break && isUsed(p.id) && after.find((next) => next.id === p.id)?.is_break,
  )
  if (paused) {
    return refuse(
      `Des cours sont placés sur « ${paused.name} » : elle ne peut pas devenir une pause.`,
      'period_has_lessons',
    )
  }
  const sorted = [...after].sort((a, b) => a.start_time.localeCompare(b.start_time))
  for (const [index, period] of sorted.entries()) {
    if (period.end_time <= period.start_time) {
      return badRequest(
        `« ${period.name} » : la fin doit venir après le début.`,
        'period_end_before_start',
      )
    }
    const previous = sorted[index - 1]
    if (previous && period.start_time < previous.end_time) {
      return refuse(
        `« ${period.name} » (${hours(period)}) chevauche « ${previous.name} » (${hours(previous)}).`,
        'period_overlap',
      )
    }
  }
  return null
}

function roomsRefusal(before: MockRoomRecord[], after: MockRoomRecord[]) {
  const sameName = (a: MockRoomRecord, b: MockRoomRecord) =>
    a.id !== b.id && a.name.toLowerCase() === b.name.toLowerCase()
  const twin = after.find((room) => after.some((other) => sameName(room, other)))
  if (twin) {
    return badRequest(`Deux salles ne peuvent pas s'appeler « ${twin.name} ».`, 'room_name_taken')
  }
  for (const room of after) {
    const used = mockDb.timetable.entries.filter((e) => e.room === room.id).length
    if (!room.is_active && used && before.find((r) => r.id === room.id)?.is_active) {
      return refuse(
        `${room.name} sert encore à ${used} cours : changez d'abord leur salle.`,
        'room_has_lessons',
      )
    }
  }
  return null
}

function daysRefusal(school: string, days: number[]) {
  const lost = entriesOf(school)
    .map((e) => e.day)
    .sort()
    .find((day) => !days.includes(day))
  if (!lost) return null
  const day = DAY_NAMES[lost - 1]!.toLowerCase()
  return refuse(
    `Des cours sont encore placés le ${day} : retirez-les d'abord.`,
    'day_has_lessons',
  )
}

/** Comme le serveur : tout est contrôlé avant d'écrire. */
async function saveSettings({ school, request }: Context) {
  const body = (await request.json()) as ScheduleSettingsInput
  const { timetable } = mockDb
  const own = <T extends { school: string }>(list: T[]) => list.filter((x) => x.school === school)
  const others = <T extends { school: string }>(list: T[]) => list.filter((x) => x.school !== school)
  const deleted = body.deleted_periods ?? []
  const periods = merge(own(timetable.periods), school, body.periods).filter(
    (p) => !deleted.includes(p.id),
  )
  const rooms = merge(own(timetable.rooms), school, body.rooms)
  const days = body.school_days ?? schoolDaysOf(school)
  const refusal =
    periodsRefusal(own(timetable.periods), periods) ??
    roomsRefusal(own(timetable.rooms), rooms) ??
    daysRefusal(school, days)
  if (refusal) return refusal
  timetable.periods = [...others(timetable.periods), ...periods]
  timetable.rooms = [...others(timetable.rooms), ...rooms]
  timetable.schoolDays.set(school, [...days].sort())
  return HttpResponse.json(settingsOf(school))
}

export const timetableSettingsHandlers = [
  direction('get', 'settings/', ({ school }) => HttpResponse.json(settingsOf(school))),
  direction('patch', 'settings/', saveSettings),
]
