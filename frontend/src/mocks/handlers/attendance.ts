import { http, HttpResponse } from 'msw'
import type { MarkInput, MarkStatus, RollCallInput, RollCallSheetDto } from '../../api/types/attendance'
import { toIsoDate } from '../../utils/week'
import {
  absencesOf,
  attendance,
  describeSlot,
  hasStarted,
  ownAbsence,
  pupilName,
  pupilsOf,
  slotsOfDay,
  type Slot,
} from '../attendance'
import { alertParents } from '../attendanceAlerts'
import { doubtOf, phoneMoment, readingsOf, withCard } from '../badges'
import { applySimulation, mockDb } from '../db'
import { paginate, requireFeatureAccess } from '../helpers'
import { getMockSchoolSettings } from '../schoolSettings'
import type { MockUserRecord } from '../seed'
import { invalid, notFound, refuse } from './timetable'

interface Context {
  school: string
  user: MockUserRecord
  id: string
  url: URL
  request: Request
}

/** Route des présences : simulation, puis droits. */
export function attendanceRoute(
  method: 'get' | 'post',
  path: string,
  level: 'L' | 'E' | 'A',
  run: (context: Context) => Response | Promise<Response>,
) {
  return http[method](`/api/attendance/${path}`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'attendance', level)
    if ('error' in auth) return auth.error
    return run({
      school: auth.schoolId,
      user: auth.user,
      id: String(params.id ?? ''),
      url: new URL(request.url),
      request,
    })
  })
}

const isDirection = (user: MockUserRecord) => user.role !== 'TEACHER'
export const fullName = (user: MockUserRecord) => `${user.first_name} ${user.last_name}`.trim()

function visibleSlots(school: string, user: MockUserRecord, date: string): Slot[] {
  const slots = slotsOfDay(school, date)
  if (isDirection(user)) return slots
  const own = mockDb.teachers.filter((t) => t.school === school && t.user === user.id)
  return slots.filter(
    (slot) =>
      own.some((t) => slot.teachers.includes(t.id)) || slot.rollCall?.done_by === user.id,
  )
}

function findSlot(
  { school, user }: Context,
  target: { classroom?: string | null; date?: string | null; start_time?: string | null },
) {
  return visibleSlots(school, user, target.date ?? '').find(
    (s) => s.classroom === target.classroom && s.start_time === target.start_time,
  )
}

function sheetOf({ school, user }: Context, slot: Slot): RollCallSheetDto {
  const { absences, corrections } = attendance()
  const marks = absences.filter((a) => a.roll_call === slot.rollCall?.id)
  return {
    slot: describeSlot(slot),
    late_after_minutes: getMockSchoolSettings(school).late_after_minutes,
    server_time: new Date().toISOString(),
    pupils: pupilsOf(slot.classroom).map((pupil) => {
      const mark = marks.find((a) => a.student === pupil.id)
      return {
        ...withCard(pupil),
        ...(slot.rollCall && { card_code: null }),
        read_at: slot.rollCall?.readings?.[pupil.id] ?? null,
        without_card: slot.rollCall?.readings?.[pupil.id] === null,
        status: mark?.status ?? 'PRESENT',
        late_minutes: mark?.late_minutes ?? 0,
      }
    }),
    corrections: isDirection(user)
      ? corrections
          .filter((c) => c.roll_call === slot.rollCall?.id)
          .map((c) => ({
            id: c.id,
            student: pupilName(c.student),
            old_status: c.old_status,
            old_minutes: c.old_minutes,
            new_status: c.new_status,
            new_minutes: c.new_minutes,
            reason: c.reason,
            corrected_by: c.corrected_by,
            created_at: c.created_at,
          }))
          .reverse()
      : [],
  }
}

/** Sous le délai choisi par la direction, un retard compte comme une présence. */
function settled(school: string, { status, late_minutes = 0 }: MarkInput): [MarkStatus, number] {
  if (status !== 'LATE') return [status, 0]
  const isLate = late_minutes >= getMockSchoolSettings(school).late_after_minutes
  return isLate ? ['LATE', late_minutes] : ['PRESENT', 0]
}

function writeMark(call: string, student: string, [status, late_minutes]: [MarkStatus, number]) {
  const db = attendance()
  db.absences = db.absences.filter((a) => a.roll_call !== call || a.student !== student)
  if (status === 'PRESENT') return
  db.absences.push({ id: crypto.randomUUID(), roll_call: call, student, status, late_minutes })
}

async function closeRollCall(context: Context) {
  const { school, user, request } = context
  const body = (await request.json()) as RollCallInput
  const key = request.headers.get('Idempotency-Key') ?? undefined
  const at = phoneMoment(body.phone_time)
  const slot = findSlot(context, body)
  if (!slot) return notFound()
  if (slot.rollCall?.key && slot.rollCall.key === key) {
    return HttpResponse.json(sheetOf(context, slot))
  }
  if (slot.rollCall) return refuse('Cet appel est déjà terminé.', 'roll_call_already_done')
  if (!hasStarted(slot)) {
    return refuse("Ce cours n'a pas encore commencé.", 'lesson_not_started')
  }
  if (slot.date < toIsoDate(at) && !isDirection(user)) {
    return refuse(
      "Cette journée est passée : demandez à la direction de faire l'appel.",
      'roll_call_day_over',
    )
  }
  const { classroom, date, start_time, end_time, label, minutes } = slot
  if (!pupilsOf(classroom).length) {
    return refuse("Cette classe n'a aucun élève.", 'classroom_empty')
  }
  const rollCall = {
    id: crypto.randomUUID(),
    school,
    classroom,
    date,
    start_time,
    end_time,
    label,
    minutes,
    done_at: at.toISOString(),
    key,
    doubt: doubtOf(body.phone_time),
    readings: readingsOf(body),
    done_by: user.id,
    done_by_name: fullName(user),
  }
  attendance().rollCalls.push(rollCall)
  for (const mark of body.marks) writeMark(rollCall.id, mark.student, settled(school, mark))
  alertParents(
    rollCall,
    attendance().absences.filter((a) => a.roll_call === rollCall.id),
  )
  return HttpResponse.json(sheetOf(context, { ...slot, rollCall }), { status: 201 })
}

async function correctRollCall(context: Context) {
  const { school, user, id, request } = context
  const db = attendance()
  const call = db.rollCalls.find((r) => r.id === id && r.school === school)
  if (!call) return notFound()
  const { reason, marks } = (await request.json()) as { reason: string; marks: MarkInput[] }
  if (!reason?.trim()) return invalid('reason', 'Ce champ ne peut être vide.')
  let changed = 0
  for (const mark of marks) {
    const old = db.absences.find((a) => a.roll_call === id && a.student === mark.student)
    const [status, minutes] = settled(school, mark)
    if (status === (old?.status ?? 'PRESENT') && minutes === (old?.late_minutes ?? 0)) continue
    writeMark(id, mark.student, [status, minutes])
    alertParents(call, [{ student: mark.student, status, late_minutes: minutes }])
    db.corrections.push({
      id: crypto.randomUUID(),
      roll_call: id,
      student: mark.student,
      old_status: old?.status ?? 'PRESENT',
      old_minutes: old?.late_minutes ?? 0,
      new_status: status,
      new_minutes: minutes,
      reason,
      corrected_by: fullName(user),
      created_at: new Date().toISOString(),
    })
    changed += 1
  }
  if (!changed) return refuse('Cette correction ne change rien.', 'nothing_to_correct')
  return HttpResponse.json(sheetOf(context, findSlot(context, call)!))
}

export const attendanceHandlers = [
  attendanceRoute('get', 'roll-calls/', 'L', ({ school, user, url }) => {
    const date = url.searchParams.get('date') ?? toIsoDate(new Date())
    return HttpResponse.json({ date, results: visibleSlots(school, user, date).map(describeSlot) })
  }),
  attendanceRoute('get', 'roll-calls/sheet/', 'L', (context) => {
    const slot = findSlot(context, Object.fromEntries(context.url.searchParams))
    return slot ? HttpResponse.json(sheetOf(context, slot)) : notFound()
  }),
  attendanceRoute('post', 'roll-calls/', 'E', closeRollCall),
  attendanceRoute('post', 'roll-calls/:id/correct/', 'A', correctRollCall),
  attendanceRoute('get', 'absences/', 'A', ({ school, url }) => {
    const wanted = (key: string, value: string) => {
      const asked = url.searchParams.get(key)
      return !asked || asked === value
    }
    const rows = absencesOf(school)
      .filter(
        (row) =>
          wanted('date', row.date) &&
          wanted('classroom', row.classroom.id) &&
          wanted('student', row.student.id),
      )
      .map((row) => ({ ...ownAbsence(row), student: row.student, classroom: row.classroom }))
    return HttpResponse.json(paginate(rows, url))
  }),
]
