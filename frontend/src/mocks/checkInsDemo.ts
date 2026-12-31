import { addDays, mondayOf, toIsoDate } from '../utils/week'
import { expectedShifts, inMinutes, lateMinutes, newRecord, type Shift } from './checkIns'
import { mockDb } from './db'
import type { MockCheckIns } from './seed/checkIns'
import { SCHOOL_A_ID, deterministicUuid } from './seed/constants'
import { teacherName } from './timetable'

const DEMO_TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'

const at = (start: string, minutes: number) => {
  const total = inMinutes(start) + minutes
  return [Math.floor(total / 60), total % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

/** Minutes après le début ; sans nombre : pas de pointage. */
function delayOf(isToday: boolean, index: number, day: number): number | null {
  if (!isToday) return (index + day) % 7 === 3 ? 19 : -((index * 3 + day) % 9)
  return [-4, 19, -2, null, -5, -1][index % 6]!
}

/** Les Palmiers, depuis le premier du mois ou le lundi : à l'heure, sauf quelques cas. */
export function seedCheckIns(): MockCheckIns {
  const school = SCHOOL_A_ID
  const db: MockCheckIns = {
    records: [],
    corrections: [],
    phones: new Map(),
    codes: new Map(),
  }
  const today = toIsoDate(new Date())
  const [monday, firstOfMonth] = [mondayOf(today), `${today.slice(0, 8)}01`]
  const team = mockDb.teachers.filter((t) => t.school === school)
  const own = team.find((t) => t.email === DEMO_TEACHER)?.id
  for (let day = monday < firstOfMonth ? monday : firstOfMonth; day <= today; day = addDays(day, 1)) {
    const isToday = day === today
    for (const shift of expectedShifts(school, day)) {
      const index = team.findIndex((t) => t.id === shift.teacher)
      // L'arrivée du jour de l'enseignant de démonstration reste à pointer
      if (isToday && shift.teacher === own) continue
      addArrival(db, shift, delayOf(isToday, index, Number(day.slice(8))), isToday && index === 2)
    }
  }
  for (const { id } of team) {
    if (db.records.some((r) => r.teacher === id && !r.noted_reason)) {
      db.phones.set(id, { name: 'Téléphone Android', linked_at: `${monday}T07:20:00` })
    }
  }
  noteForgotten(db, own)
  // Une arrivée scannée sans réseau et envoyée bien plus tard
  const [late] = db.records.filter((r) => r.date < today && r.teacher !== own)
  if (late) late.doubt = 'LATE'
  return db
}

function addArrival(db: MockCheckIns, shift: Shift, delay: number | null, isElsewhere: boolean) {
  if (delay === null) return
  const arrived_at = at(shift.start_time, delay)
  if (`${shift.date} ${arrived_at}` > `${toIsoDate(new Date())} ${new Date().toTimeString()}`) return
  db.records.push(
    newRecord(SCHOOL_A_ID, shift, {
      id: deterministicUuid('ef400000', db.records.length + 1),
      expected_room: shift.lessons[0]!.room_name,
      arrived_at,
      late_minutes: lateMinutes(SCHOOL_A_ID, shift.start_time, arrived_at),
      other_room: isElsewhere ? 'Bibliothèque' : null,
    }),
  )
}

/** Son dernier matin : le téléphone était déchargé, la direction a noté l'arrivée. */
function noteForgotten(db: MockCheckIns, teacher?: string) {
  const row = db.records.filter((r) => r.teacher === teacher && r.label === 'Matin').at(-1)
  if (!row) return
  const reason = 'téléphone déchargé'
  Object.assign(row, { noted_reason: reason, arrived_at: row.start_time, late_minutes: 0 })
  db.corrections.push({
    id: deterministicUuid('ef500000', 1),
    school: row.school,
    teacher: teacherName(row.teacher),
    date: row.date,
    start_time: row.start_time,
    old_status: '',
    old_time: null,
    new_status: 'PRESENT',
    new_time: row.start_time,
    reason,
    corrected_by: 'Direction Palmiers',
    created_at: new Date(`${row.date}T08:05:00`).toISOString(),
  })
}
