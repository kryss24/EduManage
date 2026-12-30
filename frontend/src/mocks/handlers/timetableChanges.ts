import { http, HttpResponse } from 'msw'
import type { LessonChangeInput } from '../../api/types/timetable'
import { toIsoDate, weekday } from '../../utils/week'
import { applySimulation, authenticateBearer, mockDb } from '../db'
import { resolveScopedSchool } from '../helpers'
import { clashOn, describeEntry, periodOf, publicLesson, schoolDaysOf, weekOf } from '../timetable'
import { buildParentChildrenList, requireParentUser } from './parent/helpers'
import { direction, invalid, notFound, refuse, type Context } from './timetable'

const dateIn = (request: Request) =>
  new URL(request.url).searchParams.get('date') ?? toIsoDate(new Date())

async function changeLesson({ school, user, request }: Context) {
  const { timetable } = mockDb
  const body = (await request.json()) as LessonChangeInput
  const record = timetable.entries.find((e) => e.id === body.entry && e.school === school)
  if (!record) return invalid('entry', 'Cours inconnu.')
  const entry = describeEntry(record)
  if (weekday(body.date) !== entry.day) {
    return invalid('date', "Ce cours n'a pas lieu ce jour-là.")
  }
  if (timetable.changes.some((c) => c.entry === entry.id && c.date === body.date)) {
    return invalid(
      'date',
      "Ce cours est déjà changé ce jour-là : revenez d'abord au cours prévu.",
    )
  }
  let refused = null
  let details = {}
  if (body.kind === 'REPLACED') {
    const { substitute } = body
    if (substitute === entry.teacher) {
      return invalid('substitute', 'Cet enseignant donne déjà ce cours.')
    }
    const wanted = { ...entry, teacher: substitute }
    refused = clashOn(school, body.date, entry.period, wanted, entry.id)
    details = { substitute }
  }
  if (body.kind === 'MOVED') {
    const { new_date, new_period, new_room = entry.room } = body
    if (!schoolDaysOf(school).includes(weekday(new_date))) {
      return invalid('new_date', "Ce n'est pas un jour de cours.")
    }
    if (periodOf(new_period).is_break) {
      return invalid('new_period', 'Une pause ne reçoit pas de cours.')
    }
    if (new_date === body.date && new_period === entry.period && new_room === entry.room) {
      return invalid('new_period', 'Le cours est déjà à cette place.')
    }
    const leaves = new_date === body.date ? entry.id : undefined
    refused = clashOn(school, new_date, new_period, { ...entry, room: new_room }, leaves)
    details = { new_date, new_period, new_room }
  }
  if (refused) return refuse(refused.detail, refused.code)
  const change = {
    id: crypto.randomUUID(),
    entry: entry.id,
    date: body.date,
    kind: body.kind,
    reason: body.reason?.trim() ?? '',
    created_by_name: `${user.first_name} ${user.last_name}`.trim(),
    ...details,
  }
  timetable.changes.push(change)
  return HttpResponse.json(change, { status: 201 })
}

function undoChange({ school, id }: Context) {
  const { timetable } = mockDb
  const change = timetable.changes.find((c) => c.id === id)
  const record = timetable.entries.find((e) => e.id === change?.entry && e.school === school)
  if (!change || !record) return notFound()
  const entry = describeEntry(record)
  const refused = clashOn(school, change.date, entry.period, entry, entry.id)
  if (refused) return refuse(refused.detail, refused.code)
  timetable.changes = timetable.changes.filter((c) => c.id !== id)
  return new HttpResponse(null, { status: 204 })
}

export const timetableChangeHandlers = [
  direction('post', 'changes/', changeLesson),
  direction('delete', 'changes/:id/', undoChange),

  http.get('/api/timetable/mine/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const user = authenticateBearer(request)
    if (user?.role !== 'TEACHER') {
      return HttpResponse.json(
        { detail: 'Accès réservé aux enseignants.' },
        { status: user ? 403 : 401 },
      )
    }
    const scoped = resolveScopedSchool(request, user)
    if ('error' in scoped) return scoped.error
    const id =
      mockDb.teachers.find((t) => t.school === scoped.schoolId && t.user === user.id)?.id ?? ''
    const week = weekOf(scoped.schoolId, { kind: 'teacher', id }, dateIn(request))
    const lessons = week.lessons.map((lesson) => ({
      ...publicLesson(lesson),
      is_substitute: lesson.substitute === id,
    }))
    return HttpResponse.json({ ...week, lessons })
  }),

  http.get('/api/parent/children/:studentId/timetable/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error
    const child = buildParentChildrenList(auth.user).find(
      (c) => c.student_id === params.studentId,
    )
    if (!child) return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    const week = weekOf(
      child.school,
      { kind: 'classroom', id: child.classroom ?? '' },
      dateIn(request),
    )
    return HttpResponse.json({ ...week, lessons: week.lessons.map(publicLesson) })
  }),
]
