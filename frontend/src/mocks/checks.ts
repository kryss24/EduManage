import type { FindingDetailDto, FindingKind } from '../api/types/checks'
import { hoursText } from '../features/timetable/lessons'
import { toIsoDate } from '../utils/week'
import { absencesOf, attendance, pupilName, slotsOfDay } from './attendance'
import { shiftsOfDay, stateOf } from './checkIns'
import { mockDb } from './db'
import { getMockSchoolSettings } from './schoolSettings'
import { teacherName } from './timetable'

type Found = Omit<FindingDetailDto, 'comment' | 'closed_at' | 'closed_by' | 'classroom_name'>

const className = (id: string | null) =>
  mockDb.classrooms.find((c) => c.id === id)?.name ?? null
const clock = (iso: string) => new Date(iso).toTimeString().slice(0, 5)
const timeNow = () => new Date().toTimeString().slice(0, 5)

function found(kind: FindingKind, key: string, label: string, fields: Partial<Found>): Found {
  const none = { time: null, who: '', student: null, teacher: null, classroom: null, lines: [] }
  return { id: `${kind}-${key}`, kind, label, day: '', ...none, ...fields }
}

function arrivalsOn(school: string, day: string): Found[] {
  const settings = getMockSchoolSettings(school)
  return shiftsOfDay(school, day).flatMap((shift) => {
    const { teacher, start_time: time, record } = shift
    const who = teacherName(teacher)
    const classroom = shift.lessons[0]?.classroom ?? null
    const links = { day, time, who, teacher, classroom }
    const key = `${teacher}-${day}-${time}`
    const rows: Found[] = []
    if (settings.check_missing_check_in && stateOf(school, shift) === 'MISSING') {
      const lines = [`Arrivée attendue à ${time}. Rien n’est noté.`]
      rows.push(found('MISSING_CHECK_IN', key, 'Cours sans pointage', { ...links, lines }))
    }
    if (settings.check_wrong_room && record?.other_room && !record.noted_reason) {
      const lines = [
        `${record.other_room} scannée à ${record.arrived_at}.`,
        `Salle prévue : ${record.expected_room}.`,
      ]
      rows.push(found('WRONG_ROOM', key, 'Autre salle scannée', { ...links, lines }))
    }
    if (settings.check_phone_clock && record?.doubt) {
      const lines = [`Arrivée notée à ${record.arrived_at}, sans réseau.`]
      const label =
        record.doubt === 'CLOCK' ? 'Heure du téléphone à vérifier' : 'Envoyé plus de 48 h après'
      rows.push(found('PHONE_CLOCK', key, label, { ...links, lines }))
    }
    return rows
  })
}

function callsOn(school: string, day: string): Found[] {
  const settings = getMockSchoolSettings(school)
  if (!settings.check_missing_roll_call) return []
  const now = `${toIsoDate(new Date())} ${timeNow()}`
  return slotsOfDay(school, day)
    .filter((slot) => !slot.rollCall && `${day} ${slot.end_time}` <= now)
    .filter((slot) => mockDb.enrollments.some((e) => e.classroom === slot.classroom))
    .map(({ classroom, start_time: time, teachers }) =>
      found('MISSING_ROLL_CALL', `${classroom}-${day}-${time}`, 'Appel non fait', {
        day,
        time,
        classroom,
        teacher: teachers[0] ?? null,
        who: teachers[0] ? teacherName(teachers[0]) : '',
        lines: [`Cours commencé à ${time}. L’appel n’a pas été terminé.`],
      }),
    )
}

/** Présent à un appel, absent au suivant. */
function departuresOn(school: string, day: string): Found[] {
  const settings = getMockSchoolSettings(school)
  if (!settings.check_left_during_day) return []
  const absences = absencesOf(school).filter((a) => a.date === day && a.status === 'ABSENT')
  const calls = attendance()
    .rollCalls.filter((r) => r.school === school && r.date === day)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
  const seen = new Set<string>()
  return absences.reverse().flatMap((absence) => {
    const { student, classroom, start_time: time, state } = absence
    const mine = calls.filter((r) => r.classroom === classroom.id)
    const call = mine.find((r) => r.start_time === time)!
    const before = mine[mine.indexOf(call) - 1]
    const wasAbsent = absences.some(
      (a) => a.student.id === student.id && a.start_time === before?.start_time,
    )
    if (!before || wasAbsent || state === 'ACCEPTED' || seen.has(student.id)) return []
    seen.add(student.id)
    const e = mockDb.students.find((s) => s.id === student.id)!.gender === 'F' ? 'e' : ''
    const limit = settings.afternoon_starts_at
    const label =
      before.start_time < limit && time >= limit
        ? `Présent${e} le matin, absent${e} l’après-midi`
        : `Présent${e} à ${before.start_time}, absent${e} à ${time}`
    const card = before.readings?.[student.id]
    const first = card
      ? `Carte scannée à ${clock(card)}.`
      : `Noté${e} présent${e} à ${before.start_time} par ${before.done_by_name}.`
    const lines = [`${first} Noté${e} absent${e} à ${time} par ${call.done_by_name}.`]
    const told = mockDb.parentNotifications.find((n) =>
      n.event?.startsWith(`${day}:PM:${student.id}`),
    )
    if (told) lines.push(`Parents prévenus à ${clock(told.created_at)}.`)
    return [
      found('LEFT_DURING_DAY', `${student.id}-${day}`, label, {
        day,
        time,
        who: `${student.last_name} ${student.first_name}`,
        student: student.id,
        classroom: classroom.id,
        lines,
      }),
    ]
  })
}

function repeated(school: string, day: string): Found[] {
  const settings = getMockSchoolSettings(school)
  if (!settings.check_repeated_absences) return []
  const totals = new Map<string, { minutes: number; classroom: string }>()
  for (const row of absencesOf(school)) {
    if (row.status !== 'ABSENT' || row.state === 'ACCEPTED') continue
    const minutes = (totals.get(row.student.id)?.minutes ?? 0) + row.minutes
    totals.set(row.student.id, { minutes, classroom: row.classroom.id })
  }
  const step = settings.repeated_absence_hours * 60
  return [...totals]
    .filter(([, { minutes }]) => minutes >= step)
    .map(([student, { minutes, classroom }]) => {
      const { last_name, first_name } = pupilName(student)
      const label = `${hoursText(minutes)} d’absence non justifiées`
      return found('REPEATED_ABSENCES', `${student}-${Math.floor(minutes / step)}`, label, {
        day,
        student,
        classroom,
        who: `${last_name} ${first_name}`,
        lines: ['Total de la séquence en cours, sans les absences déjà justifiées.'],
      })
    })
}

/** Les deux derniers jours d'appel : assez pour montrer chaque sorte de constat. */
export function findingsOf(school: string): FindingDetailDto[] {
  const days = [...new Set(attendance().rollCalls.map((r) => r.date))].sort().slice(-2)
  const today = days.at(-1) ?? toIsoDate(new Date())
  const live = [
    ...days.flatMap((day) => [
      ...arrivalsOn(school, day),
      ...callsOn(school, day),
      ...departuresOn(school, day),
    ]),
    ...repeated(school, today),
  ]
  const closed = mockDb.closedFindings
  // Un constat traité reste dans la liste, même si la situation a changé depuis
  const kept = [...closed.values()]
    .filter((row) => row.school === school && !live.some(({ id }) => id === row.finding.id))
    .map(({ finding }) => finding)
  return [...live, ...kept]
    .map((row) => ({
      comment: '',
      closed_at: null,
      closed_by: null,
      ...row,
      classroom_name: className(row.classroom),
      ...closed.get(row.id)?.outcome,
    }))
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) ||
        (b.time ?? '').localeCompare(a.time ?? '') ||
        a.id.localeCompare(b.id),
    )
}
