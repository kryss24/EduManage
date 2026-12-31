import { http, HttpResponse } from 'msw'
import type { OfflineWeekDto } from '../../api/types/badges'
import { addDays, toIsoDate } from '../../utils/week'
import { describeSlot, pupilsOf, slotsOfDay } from '../attendance'
import { badges, cardOf, cardState, withCard } from '../badges'
import { describeShift, shiftsOfDay } from '../checkIns'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'
import { getMockSchoolSettings } from '../schoolSettings'
import { fullName } from './attendance'
import { notFound } from './timetable'

const DAYS = 7

function offlineWeek(school: string, userId: string): OfflineWeekDto {
  const settings = getMockSchoolSettings(school)
  const today = toIsoDate(new Date())
  const days = Array.from({ length: DAYS }, (_, index) => addDays(today, index))
  const me = mockDb.teachers.find((t) => t.school === school && t.user === userId && t.is_active)
  const slots = days
    .flatMap((day) => slotsOfDay(school, day))
    .filter((slot) => me && slot.teachers.includes(me.id))
    .map(describeSlot)
  const classrooms = new Map(slots.map((slot) => [slot.classroom.id, slot.classroom.name]))
  const isActive = settings.check_in_enabled
  return {
    server_time: new Date().toISOString(),
    timezone: mockDb.schools.find((s) => s.id === school)!.timezone,
    until: days.at(-1)!,
    late_after_minutes: settings.late_after_minutes,
    opens_before: isActive ? settings.check_in_opens_before : 0,
    slots,
    classrooms: [...classrooms].map(([id, name]) => ({
      id,
      name,
      pupils: pupilsOf(id).map(withCard),
    })),
    check_in: {
      active: isActive && Boolean(me),
      opens_before: settings.check_in_opens_before,
      late_after: settings.check_in_late_after,
      shifts: days
        .flatMap((day) => shiftsOfDay(school, day))
        .filter((shift) => shift.teacher === me?.id)
        .map((shift) => describeShift(school, shift)),
    },
  }
}

export const badgesHandlers = [
  http.get('/api/badges/offline/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'attendance', 'E')
    if ('error' in auth) return auth.error
    return HttpResponse.json(offlineWeek(auth.schoolId, auth.user.id))
  }),
  http.get('/api/badges/students/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const student = mockDb.students.find((s) => s.id === params.id && s.school === auth.schoolId)
    return student ? HttpResponse.json(cardState(student.id)) : notFound()
  }),
  http.post('/api/badges/students/:id/replace/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const student = mockDb.students.find((s) => s.id === params.id && s.school === auth.schoolId)
    if (!student) return notFound()
    const { remark } = (await request.json()) as { remark: string }
    const old = cardOf(student.id)
    const now = new Date()
    const ended = {
      id: old.code,
      created_at: old.created_at,
      ended_on: toIsoDate(now),
      remark,
      replaced_by: fullName(auth.user),
    }
    badges().set(student.id, {
      code: crypto.randomUUID().replaceAll('-', '').toUpperCase(),
      created_at: now.toISOString(),
      previous: [ended, ...old.previous],
    })
    return HttpResponse.json(cardState(student.id))
  }),
]
