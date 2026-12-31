import { addDays, toIsoDate, weekday } from '../utils/week'
import { alertParents } from './attendanceAlerts'
import { expectedSlots, hasStarted, pupilsOf, type Slot } from './attendance'
import { mockDb } from './db'
import { SCHOOL_A_ID, deterministicUuid } from './seed/constants'
import type {
  MockAbsenceRecord,
  MockAttendance,
  MockJustificationRecord,
  MockRollCallRecord,
} from './seed/attendance'
import { schoolDaysOf, teacherName } from './timetable'

/** Classe de l'enseignant de démonstration : son appel du jour reste à faire. */
const OPEN_CLASS = 'CP1'
const PAST_DAYS = 5

/** Les cinq derniers jours de cours, puis aujourd'hui. */
function recentDays(school: string): string[] {
  const days = schoolDaysOf(school)
  const today = toIsoDate(new Date())
  const past: string[] = []
  for (let day = addDays(today, -1); past.length < PAST_DAYS; day = addDays(day, -1)) {
    if (days.includes(weekday(day))) past.unshift(day)
  }
  return [...past, today]
}

const at = (date: string, time: string, minutesLater: number) =>
  new Date(new Date(`${date}T${time}:00`).getTime() + minutesLater * 60_000).toISOString()

/** Les Palmiers : quelques absents et retardataires dans chaque classe. */
export function seedAttendance(): MockAttendance {
  const school = SCHOOL_A_ID
  const db: MockAttendance = { rollCalls: [], absences: [], corrections: [], justifications: [] }
  const days = recentDays(school)
  days.forEach((date, dayIndex) => {
    expectedSlots(school, date).forEach((slot, index) => {
      const name = mockDb.classrooms.find((c) => c.id === slot.classroom)!.name
      const isToday = dayIndex === days.length - 1
      if (!hasStarted(slot) || (isToday && name === OPEN_CLASS)) return
      if (doneAt(slot, index) > new Date().toISOString()) return
      // Un appel oublié la veille
      if (dayIndex === days.length - 2 && name === 'CM2' && slot.start_time >= '12:00') return
      const call = addCall(db, school, slot, index)
      const pupils = pupilsOf(slot.classroom)
      if (name === OPEN_CLASS || !pupils.length) return
      const pick = (offset: number) => pupils[(dayIndex * 3 + offset) % pupils.length]!.id
      if (index % 2 === 0) addMark(db, call, pick(index), 0)
      if (index % 3 === 0) addMark(db, call, pick(index + 1), 10 + 5 * (index % 4))
      if (index % 3 === 1) addReadings(db, call, pupils, pick(index + 2))
    })
  })
  addFamily(db, school, days)
  addReasons(db, school, days)
  return db
}

const doneAt = (slot: Slot, index: number) => at(slot.date, slot.start_time, 6 + (index % 9))

function addCall(db: MockAttendance, school: string, slot: Slot, index: number) {
  const teacher = mockDb.teachers.find((t) => t.id === slot.teachers[0])!
  const call: MockRollCallRecord = {
    id: deterministicUuid('ef100000', db.rollCalls.length + 1),
    school,
    classroom: slot.classroom,
    date: slot.date,
    start_time: slot.start_time,
    end_time: slot.end_time,
    label: slot.label,
    minutes: slot.minutes,
    done_at: doneAt(slot, index),
    done_by: teacher.user ?? teacher.id,
    done_by_name: teacherName(teacher.id),
  }
  db.rollCalls.push(call)
  return call
}

/** Classe qui scanne ses cartes ; un élève a oublié la sienne. */
function addReadings(
  db: MockAttendance,
  call: MockRollCallRecord,
  pupils: { id: string }[],
  forgetful: string,
) {
  const absent = db.absences.filter((a) => a.roll_call === call.id).map((a) => a.student)
  call.readings = Object.fromEntries(
    pupils
      .filter(({ id }) => !absent.includes(id))
      .map(({ id }, rank) => [id, id === forgetful ? null : at(call.date, call.start_time, rank % 6)]),
  )
}

/** Sans minutes : absent. */
function addMark(db: MockAttendance, call: MockRollCallRecord, student: string, late: number) {
  const kept = db.absences.find((a) => a.roll_call === call.id && a.student === student)
  if (kept) return
  const row: MockAbsenceRecord = {
    id: deterministicUuid('ef200000', db.absences.length + 1),
    roll_call: call.id,
    student,
    status: late ? 'LATE' : 'ABSENT',
    late_minutes: late,
  }
  db.absences.push(row)
}

function addReason(
  db: MockAttendance,
  school: string,
  fields: Pick<MockJustificationRecord, 'student' | 'reason' | 'status' | 'created_by'> & {
    date: string
    answer?: string
  },
) {
  const { date, answer = '', ...rest } = fields
  db.justifications.push({
    id: deterministicUuid('ef300000', db.justifications.length + 1),
    school,
    start_date: date,
    end_date: date,
    answer,
    from_parent: true,
    created_at: at(date, '18:00', db.justifications.length * 7),
    proof: null,
    ...rest,
  })
}

/** L'enfant du parent de démonstration : un cas de chaque sorte. */
function addFamily(db: MockAttendance, school: string, days: string[]) {
  const parent = mockDb.users.find((u) => u.email === 'parent@ecole-demo-a.test')
  const guardians = mockDb.guardians.filter((g) => g.school === school && g.user === parent?.id)
  const child = mockDb.studentGuardians.find((sg) => guardians.some((g) => g.id === sg.guardian))
  const classroom = mockDb.enrollments.find((e) => e.student === child?.student)?.classroom
  if (!parent || !child || !classroom) return
  const created_by = `${parent.first_name} ${parent.last_name}`
  const callsOn = (date: string) =>
    db.rollCalls.filter((r) => r.classroom === classroom && r.date === date)
  const [, refused, accepted, late, absent] = days as [string, string, string, string, string]
  db.absences = db.absences.filter((a) => a.student !== child.student)
  for (const date of [refused, accepted, absent]) {
    for (const call of callsOn(date).slice(0, date === accepted ? 2 : 1)) {
      addMark(db, call, child.student, 0)
    }
  }
  for (const call of callsOn(late).slice(0, 1)) addMark(db, call, child.student, 10)
  for (const date of [late, absent]) {
    const [call] = callsOn(date)
    const mine = db.absences.filter((a) => a.roll_call === call?.id && a.student === child.student)
    if (call) alertParents(call, mine, db)
  }
  const student = child.student
  addReason(db, school, {
    student,
    created_by,
    date: refused,
    reason: 'Rendez-vous médical',
    status: 'REFUSED',
    answer: 'certificat demandé',
  })
  addReason(db, school, {
    student,
    created_by,
    date: accepted,
    reason: 'maladie',
    status: 'ACCEPTED',
  })
}

/** Deux motifs de parents attendent la direction. */
function addReasons(db: MockAttendance, school: string, days: string[]) {
  const family = db.justifications[0]?.student
  const calls = db.rollCalls.filter((r) => r.date === days.at(-2))
  const absent = db.absences.filter(
    (a) => a.status === 'ABSENT' && a.student !== family && calls.some((r) => r.id === a.roll_call),
  )
  const reasons = ['Fièvre depuis hier soir', 'Deuil dans la famille']
  absent.slice(0, 2).forEach(({ student }, index) => {
    const link = mockDb.studentGuardians.find((sg) => sg.student === student)
    const guardian = mockDb.guardians.find((g) => g.id === link?.guardian)
    addReason(db, school, {
      student,
      created_by: guardian ? `${guardian.first_name} ${guardian.last_name}` : 'Un parent',
      date: days.at(-2)!,
      reason: reasons[index]!,
      status: 'PENDING',
    })
  })
}
