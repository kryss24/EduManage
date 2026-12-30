import { http, HttpResponse } from 'msw'
import type {
  PeriodInput,
  RoomDto,
  TimetableEntryInput,
  TimetableScope,
  TimetableScopeKind,
} from '../../api/types/timetable'
import { DAY_NAMES, toIsoDate } from '../../utils/week'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'
import type { MockUserRecord } from '../seed'
import type { MockTimetableEntryRecord } from '../seed/timetable'
import {
  describeEntry,
  directionWeek,
  entriesOf,
  periodOf,
  periodsOf,
  schoolDaysOf,
  weekOf,
  weeklyClash,
} from '../timetable'

export const refuse = (detail: string, code: string) =>
  HttpResponse.json({ detail, code }, { status: 409 })
export const invalid = (field: string, message: string) =>
  HttpResponse.json({ [field]: [message] }, { status: 400 })
export const notFound = () => HttpResponse.json({ detail: 'Introuvable.' }, { status: 404 })
const done = () => new HttpResponse(null, { status: 204 })

export interface Context {
  school: string
  user: MockUserRecord
  id: string
  request: Request
}

/** Route de la direction : simulation, puis droits. */
export function direction(
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  run: (context: Context) => Response | Promise<Response>,
) {
  return http[method](`/api/timetable/${path}`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'classrooms', 'A')
    if ('error' in auth) return auth.error
    return run({ school: auth.schoolId, user: auth.user, id: String(params.id ?? ''), request })
  })
}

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

async function savePeriod({ school, id, request }: Context) {
  const { periods } = mockDb.timetable
  const existing = periods.find((p) => p.id === id && p.school === school)
  if (id && !existing) return notFound()
  const body = (await request.json()) as PeriodInput
  const next = { id: crypto.randomUUID(), school, ...existing, ...body }
  if (existing && next.is_break && !existing.is_break && isUsed(id)) {
    return refuse(
      'Des cours sont placés sur cette plage : elle ne peut pas devenir une pause.',
      'period_has_lessons',
    )
  }
  if (next.end_time <= next.start_time) return invalid('end_time', 'La fin doit suivre le début.')
  const other = periods.find(
    (p) =>
      p.school === school &&
      p.id !== next.id &&
      p.start_time < next.end_time &&
      p.end_time > next.start_time,
  )
  if (other) {
    return refuse(
      `Ces heures chevauchent « ${other.name} » (${other.start_time} - ${other.end_time}).`,
      'period_overlap',
    )
  }
  if (existing) Object.assign(existing, next)
  else periods.push(next)
  const saved = periodsOf(school).find((p) => p.id === next.id)
  return HttpResponse.json(saved, { status: existing ? 200 : 201 })
}

async function saveRoom({ school, id, request }: Context) {
  const { rooms, entries } = mockDb.timetable
  const existing = rooms.find((r) => r.id === id && r.school === school)
  if (id && !existing) return notFound()
  const body = (await request.json()) as Partial<RoomDto>
  const used = entries.filter((e) => e.room === id).length
  if (existing?.is_active && body.is_active === false && used) {
    return refuse(
      `${existing.name} sert encore à ${used} cours : changez d'abord leur salle.`,
      'room_has_lessons',
    )
  }
  const taken = rooms.some((r) => r.school === school && r.id !== id && r.name === body.name)
  if (taken) return invalid('name', 'Une salle porte déjà ce nom.')
  const room = existing ?? {
    id: crypto.randomUUID(),
    school,
    name: '',
    capacity: null,
    is_active: true,
  }
  Object.assign(room, body)
  if (!existing) rooms.push(room)
  return HttpResponse.json(
    settingsOf(school).rooms.find((r) => r.id === room.id),
    { status: existing ? 200 : 201 },
  )
}

const KINDS: TimetableScopeKind[] = ['classroom', 'teacher', 'room']

function scopeOf(request: Request): TimetableScope | null {
  const params = new URL(request.url).searchParams
  const kinds = KINDS.filter((kind) => params.get(kind))
  return kinds.length === 1 ? { kind: kinds[0]!, id: params.get(kinds[0]!)! } : null
}

const scopeRequired = () =>
  invalid('non_field_errors', 'Choisissez une classe, un enseignant ou une salle.')

async function saveEntry({ school, id, request }: Context) {
  const { entries } = mockDb.timetable
  const existing = entries.find((e) => e.id === id && e.school === school)
  if (id && !existing) return notFound()
  const body = (await request.json()) as TimetableEntryInput
  const next: MockTimetableEntryRecord = {
    id: crypto.randomUUID(),
    school,
    ...existing,
    subject: body.subject,
    room: body.room ?? null,
    day: existing?.day ?? body.day,
    period: existing?.period ?? body.period,
  }
  if (!mockDb.subjects.some((s) => s.id === next.subject && s.school === school)) {
    return invalid('subject', 'Matière inconnue.')
  }
  if (!schoolDaysOf(school).includes(next.day)) {
    return invalid('day', "Ce n'est pas un jour de cours.")
  }
  if (periodOf(next.period).is_break) {
    return invalid('period', 'Une pause ne reçoit pas de cours.')
  }
  const refused = weeklyClash(school, next, describeEntry(next), next.id)
  if (refused) return refuse(refused.detail, refused.code)
  if (existing) Object.assign(existing, next)
  else entries.push(next)
  return HttpResponse.json(describeEntry(next), { status: existing ? 200 : 201 })
}

/** Retire l'élément de la liste, ou répond 404. */
function removeFrom<T extends { id: string }>(list: T[], keep: (item: T) => boolean) {
  const index = list.findIndex((item) => !keep(item))
  if (index < 0) return notFound()
  list.splice(index, 1)
  return done()
}

export const timetableHandlers = [
  direction('get', 'settings/', ({ school }) => HttpResponse.json(settingsOf(school))),
  direction('patch', 'settings/', async ({ school, request }) => {
    const { school_days } = (await request.json()) as { school_days: number[] }
    if (!school_days.length) return invalid('school_days', 'Choisissez au moins un jour.')
    const lost = entriesOf(school)
      .map((e) => e.day)
      .sort()
      .find((day) => !school_days.includes(day))
    if (lost) {
      const day = DAY_NAMES[lost - 1]!.toLowerCase()
      return refuse(
        `Des cours sont encore placés le ${day} : retirez-les d'abord.`,
        'day_has_lessons',
      )
    }
    mockDb.timetable.schoolDays.set(school, [...school_days].sort())
    return HttpResponse.json(settingsOf(school))
  }),
  direction('post', 'periods/', savePeriod),
  direction('patch', 'periods/:id/', savePeriod),
  direction('delete', 'periods/:id/', ({ school, id }) =>
    isUsed(id)
      ? refuse(
          "Des cours sont placés sur cette plage : retirez-les d'abord.",
          'period_has_lessons',
        )
      : removeFrom(mockDb.timetable.periods, (p) => p.id !== id || p.school !== school),
  ),
  direction('post', 'rooms/', saveRoom),
  direction('patch', 'rooms/:id/', saveRoom),
  direction('get', 'entries/', ({ school, request }) => {
    const scope = scopeOf(request)
    if (!scope) return scopeRequired()
    return HttpResponse.json({
      results: entriesOf(school).filter((entry) => entry[scope.kind] === scope.id),
    })
  }),
  direction('post', 'entries/', saveEntry),
  direction('patch', 'entries/:id/', saveEntry),
  direction('delete', 'entries/:id/', ({ school, id }) => {
    const { timetable } = mockDb
    timetable.changes = timetable.changes.filter((c) => c.entry !== id)
    return removeFrom(timetable.entries, (e) => e.id !== id || e.school !== school)
  }),
  direction('get', 'week/', ({ school, request }) => {
    const scope = scopeOf(request)
    if (!scope) return scopeRequired()
    const date = new URL(request.url).searchParams.get('date') ?? toIsoDate(new Date())
    return HttpResponse.json(directionWeek(weekOf(school, scope, date)))
  }),
]
