import { http, HttpResponse } from 'msw'
import type { ArrivalInput, CheckInInput, MyCheckInDto, RoomCodeDto } from '../../api/types/checkIns'
import { mondayOf, toIsoDate } from '../../utils/week'
import { slotsOfDay } from '../attendance'
import { doubtOf, phoneMoment } from '../badges'
import {
  checkIns,
  describeShift,
  isOpen,
  lateMinutes,
  lessonNow,
  newRecord,
  pastShifts,
  shiftsOfDay,
  timeNow,
  type Shift,
} from '../checkIns'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'
import { getMockSchoolSettings } from '../schoolSettings'
import type { MockUserRecord } from '../seed'
import { entriesOf, teacherName } from '../timetable'
import { fullName } from './attendance'
import { invalid, notFound, refuse } from './timetable'

interface Context {
  school: string
  user: MockUserRecord
  id: string
  url: URL
  request: Request
}

function route(
  method: 'get' | 'post',
  path: string,
  level: 'E' | 'A',
  run: (context: Context) => Response | Promise<Response>,
) {
  return http[method](`/api/check-ins/${path}`, async ({ request, params }) => {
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

const timeOf = (moment: Date) => moment.toTimeString().slice(0, 5)
const isActive = (school: string) => getMockSchoolSettings(school).check_in_enabled
const disabled = () =>
  refuse("Le pointage n'est pas activé dans cette école.", 'check_in_disabled')

const profileOf = ({ school, user }: Context) =>
  mockDb.teachers.find((t) => t.school === school && t.user === user.id && t.is_active)

/** L'arrivée à noter maintenant, sinon la prochaine. */
function currentShift(school: string, teacher: string, at = new Date()) {
  const left = shiftsOfDay(school, toIsoDate(at)).filter(
    (shift) => shift.teacher === teacher && shift.end_time > timeOf(at),
  )
  const opened = left.filter((shift) => isOpen(school, shift)).at(-1)
  return { shift: opened ?? left[0], open: Boolean(opened) }
}

function rollCallOf(school: string, shift: Shift): MyCheckInDto['roll_call'] {
  const lesson = lessonNow(shift)
  const slot = slotsOfDay(school, shift.date).find(
    (s) =>
      s.classroom === lesson?.classroom &&
      !s.rollCall &&
      s.start_time <= lesson.start_time &&
      lesson.start_time < s.end_time,
  )
  if (!slot || !lesson) return null
  const { date, start_time } = slot
  return { classroom: { id: slot.classroom, name: lesson.classroom_name }, date, start_time }
}

function mine(context: Context, status = 200) {
  const { school } = context
  const teacher = profileOf(context)
  if (!teacher) return notFound()
  const { shift, open } = currentShift(school, teacher.id)
  const lesson = shift && lessonNow(shift)
  const body: MyCheckInDto = {
    active: isActive(school),
    open,
    next: shift ? describeShift(school, shift) : null,
    lesson: lesson
      ? {
          subject: lesson.subject,
          classroom: lesson.classroom_name,
          start_time: lesson.start_time,
          end_time: lesson.end_time,
          room: lesson.room_name,
        }
      : null,
    roll_call: shift && open ? rollCallOf(school, shift) : null,
    week: pastShifts(school, teacher.id, mondayOf(toIsoDate(new Date()))),
  }
  return HttpResponse.json(body, { status })
}

/** Le navigateur de démonstration ne garde pas de cookie : tout téléphone est accepté. */
async function scan(context: Context) {
  const { school, request } = context
  const teacher = profileOf(context)
  if (!teacher) return notFound()
  if (!isActive(school)) return disabled()
  const { code, phone_time } = (await request.json()) as CheckInInput
  const at = phoneMoment(phone_time)
  const room = roomCodes(school).find((r) => r.code === code)
  if (!room) {
    return refuse(
      "Ce QR n'est pas celui d'une salle de l'école, ou il a été renouvelé.",
      'room_qr_unknown',
    )
  }
  const { shift, open } = currentShift(school, teacher.id, at)
  if (!shift) return refuse("Vous n'avez plus de cours aujourd'hui.", 'no_lesson_today')
  if (!open) return refuse('Le pointage n’est pas encore ouvert.', 'too_early')
  const { records, phones } = checkIns()
  if (!phones.has(teacher.id)) {
    phones.set(teacher.id, { name: 'Ce téléphone', linked_at: new Date().toISOString() })
  }
  if (!shift.record) {
    const arrived_at = timeOf(at)
    const lesson = lessonNow(shift, arrived_at)
    records.push(
      newRecord(school, shift, {
        arrived_at,
        doubt: doubtOf(phone_time),
        late_minutes: lateMinutes(school, shift.start_time, arrived_at),
        other_room: lesson?.room && lesson.room !== room.id ? room.name : null,
      }),
    )
  }
  return mine(context, 201)
}

function arrivals(school: string, date: string) {
  return HttpResponse.json({
    active: isActive(school),
    date,
    results: shiftsOfDay(school, date).map((shift) => describeShift(school, shift)),
    corrections: checkIns()
      .corrections.filter((c) => c.school === school)
      .map(({ school: _school, ...correction }) => (void _school, correction))
      .reverse()
      .slice(0, 10),
  })
}

async function noteArrival({ school, user, request }: Context) {
  if (!isActive(school)) return disabled()
  const body = (await request.json()) as ArrivalInput
  const shift = shiftsOfDay(school, body.date).find(
    (s) => s.teacher === body.teacher && s.start_time === body.start_time,
  )
  if (!shift) return notFound()
  const reason = body.reason.trim()
  const arrived_at = body.status === 'PRESENT' ? (body.arrived_at ?? null) : null
  if (!reason) return invalid('reason', 'Ce champ ne peut être vide.')
  if (body.status === 'PRESENT' && !arrived_at) {
    return invalid('arrived_at', "Indiquez l'heure d'arrivée.")
  }
  if (!isOpen(school, shift)) {
    return refuse("Ce cours n'a pas encore commencé.", 'lesson_not_started')
  }
  if (arrived_at && arrived_at >= shift.end_time) {
    return invalid('arrived_at', "L'arrivée vient après la fin du cours.")
  }
  if (arrived_at && `${body.date} ${arrived_at}` > `${toIsoDate(new Date())} ${timeNow()}`) {
    return invalid('arrived_at', "Cette heure n'est pas encore passée.")
  }
  const old = shift.record
  if (old?.status === body.status && old.arrived_at === arrived_at) {
    return refuse('Cette correction ne change rien.', 'nothing_to_correct')
  }
  checkIns().corrections.push({
    id: crypto.randomUUID(),
    school,
    teacher: teacherName(shift.teacher),
    date: shift.date,
    start_time: shift.start_time,
    old_status: old?.status ?? '',
    old_time: old?.arrived_at ?? null,
    new_status: body.status,
    new_time: arrived_at,
    reason,
    corrected_by: fullName(user),
    created_at: new Date().toISOString(),
  })
  const changes = {
    status: body.status,
    arrived_at,
    late_minutes: arrived_at ? lateMinutes(school, shift.start_time, arrived_at) : 0,
    noted_reason: reason,
    doubt: undefined,
  }
  if (old) Object.assign(old, changes)
  else checkIns().records.push(newRecord(school, shift, changes))
  return arrivals(school, body.date)
}

function month({ school, id }: Context) {
  if (!mockDb.teachers.some((t) => t.id === id && t.school === school)) return notFound()
  const today = toIsoDate(new Date())
  return HttpResponse.json({
    active: isActive(school),
    month: today.slice(0, 7),
    phone: checkIns().phones.get(id) ?? null,
    results: pastShifts(school, id, `${today.slice(0, 8)}01`),
  })
}

function roomCodes(school: string): RoomCodeDto[] {
  const entries = entriesOf(school)
  return mockDb.timetable.rooms
    .filter((room) => room.school === school && room.is_active)
    .map(({ id, name }) => ({
      id,
      name,
      usual_classroom: entries.find((e) => e.room === id)?.classroom_name ?? null,
      // Le même code sur tous les appareils : l'affiche d'un ordinateur se scanne au téléphone
      code: id.replace('ee200000', 'c0de0000'),
      created_at: '2027-01-04T08:00:00',
      ...checkIns().codes.get(id),
    }))
}

export const checkInsHandlers = [
  route('get', 'mine/', 'E', (context) => mine(context)),
  route('post', '', 'E', scan),
  route('get', 'arrivals/', 'A', ({ school, url }) =>
    arrivals(school, url.searchParams.get('date') ?? toIsoDate(new Date())),
  ),
  route('post', 'arrivals/', 'A', noteArrival),
  route('get', 'teachers/:id/', 'A', month),
  route('post', 'teachers/:id/unlink-phone/', 'A', (context) => {
    if (!checkIns().phones.delete(context.id)) {
      return refuse("Aucun téléphone n'est lié.", 'no_phone_linked')
    }
    return month(context)
  }),
  route('get', 'room-codes/', 'A', ({ school }) =>
    HttpResponse.json({ results: roomCodes(school) }),
  ),
  route('post', 'room-codes/:id/renew/', 'A', ({ school, id }) => {
    if (!roomCodes(school).some((room) => room.id === id)) return notFound()
    checkIns().codes.set(id, { code: crypto.randomUUID(), created_at: new Date().toISOString() })
    return HttpResponse.json(roomCodes(school).find((room) => room.id === id))
  }),
]
