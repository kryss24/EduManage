import type { MarkStatus } from '../api/types/attendance'
import { DAY_NAMES, dayAndMonth, toIsoDate, weekday } from '../utils/week'
import { mockDb } from './db'
import { getMockSchoolSettings } from './schoolSettings'
import type { MockAbsenceRecord, MockAttendance, MockRollCallRecord } from './seed/attendance'

type Mark = Pick<MockAbsenceRecord, 'student' | 'late_minutes'> & { status: MarkStatus }

const halfDay = ({ school, date, start_time }: MockRollCallRecord, student: string) => {
  const isAfternoon = start_time >= getMockSchoolSettings(school).afternoon_starts_at
  return { isAfternoon, event: `${date}:${isAfternoon ? 'PM' : 'AM'}:${student}` }
}

/** « Mercredi 13 janvier, ce matin » vu d'aujourd'hui, « le matin » vu d'un autre jour. */
function moment(call: MockRollCallRecord, isAfternoon: boolean): string {
  const day = `${DAY_NAMES[weekday(call.date) - 1]!.toLowerCase()} ${dayAndMonth(call.date)}`
  const isToday = call.date === toIsoDate(new Date())
  const text = isToday
    ? `${isAfternoon ? 'cet après-midi' : 'ce matin'}, ${day}`
    : `${day}, ${isAfternoon ? 'l’après-midi' : 'le matin'}`
  return `${text[0]!.toUpperCase()}${text.slice(1)}`
}

function textOf(call: MockRollCallRecord, mark: Mark, isAfternoon: boolean, corrected: boolean) {
  const { first_name: name, gender } = mockDb.students.find((s) => s.id === mark.student)!
  const e = gender === 'F' ? 'e' : ''
  const day = moment(call, isAfternoon)
  const end = corrected ? 'L’école a corrigé l’appel.' : ''
  if (mark.status === 'ABSENT') {
    const hour = new Date(call.done_at).toTimeString().slice(0, 5)
    return [`${name} est noté${e} absent${e}`, `${day}. ${end || `Appel terminé à ${hour}.`}`]
  }
  if (mark.status === 'LATE') {
    return [`${name} est arrivé${e} en retard`, `${day}, ${mark.late_minutes} min de retard. ${end}`]
  }
  return [`${name} était bien présent${e}`, `${day}. ${end}`]
}

/** Prévient les parents, une fois par enfant et par demi-journée ; à nouveau si l'école corrige. */
export function alertParents(call: MockRollCallRecord, marks: Mark[], seed?: MockAttendance) {
  const school = mockDb.schools.find((s) => s.id === call.school)!
  if (school.plan === 'STARTER' || !getMockSchoolSettings(call.school).absence_alerts) return
  for (const mark of marks) {
    const { isAfternoon, event } = halfDay(call, mark.student)
    const sent = mockDb.parentNotifications.filter((n) => n.event?.startsWith(event))
    const known: MarkStatus = (sent.at(-1)?.event?.split(':').at(-1) as MarkStatus) ?? 'PRESENT'
    if (known === mark.status) continue
    const [title, message] = textOf(call, mark, isAfternoon, sent.length > 0)
    const link = new URLSearchParams({ child: mark.student })
    if (mark.status === 'ABSENT') link.set('reason', call.date)
    const guardians = mockDb.studentGuardians.filter((sg) => sg.student === mark.student)
    for (const { guardian } of guardians) {
      const parent = mockDb.guardians.find((g) => g.id === guardian)?.user
      if (!parent) continue
      mockDb.parentNotifications.push({
        id: crypto.randomUUID(),
        school: call.school,
        parent_user: parent,
        student_id: mark.student,
        title: title!,
        message: message!.trim(),
        category: 'ATTENDANCE',
        link: `/parent/attendance?${link}`,
        event: `${event}:${mark.status}`,
        is_read: Boolean(seed) && mark.status === 'LATE',
        created_at: seed ? call.done_at : new Date().toISOString(),
      })
    }
  }
}
