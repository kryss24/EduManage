import { http, HttpResponse } from 'msw'
import type {
  TimetableEntryInput,
  TimetableScope,
  TimetableScopeKind,
} from '../../api/types/timetable'
import { toIsoDate } from '../../utils/week'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'
import type { MockUserRecord } from '../seed'
import type { MockTimetableEntryRecord } from '../seed/timetable'
import {
  describeEntry,
  directionWeek,
  entriesOf,
  periodOf,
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
