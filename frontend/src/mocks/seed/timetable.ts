import type { PeriodDto, RoomDto } from '../../api/types/timetable'
import { addDays, mondayOf, toIsoDate } from '../../utils/week'
import { SCHOOL_A_ID, deterministicUuid } from './constants'
import type { MockDatabaseState } from './types'

export type MockPeriodRecord = PeriodDto & { school: string }
export type MockRoomRecord = RoomDto & { school: string }

/** L'enseignant n'est pas copié : il se lit dans la matière. */
export interface MockTimetableEntryRecord {
  id: string
  school: string
  subject: string
  day: number
  period: string
  room: string | null
}

export interface MockTimetableChangeRecord {
  id: string
  entry: string
  date: string
  kind: 'CANCELLED' | 'MOVED' | 'REPLACED'
  substitute?: string
  new_date?: string
  new_period?: string
  new_room?: string | null
  reason: string
  created_by_name: string
}

export interface MockTimetable {
  schoolDays: Map<string, number[]>
  periods: MockPeriodRecord[]
  rooms: MockRoomRecord[]
  entries: MockTimetableEntryRecord[]
  changes: MockTimetableChangeRecord[]
}

export const emptyTimetable = (): MockTimetable => ({
  schoolDays: new Map(),
  periods: [],
  rooms: [],
  entries: [],
  changes: [],
})

const PERIODS: [name: string, start: string, end: string, isBreak?: true][] = [
  ['1re heure', '07:30', '08:30'],
  ['2e heure', '08:30', '09:30'],
  ['Récréation', '09:30', '10:00', true],
  ['3e heure', '10:00', '11:00'],
  ['4e heure', '11:00', '12:00'],
  ['Pause de midi', '12:00', '13:00', true],
  ['5e heure', '13:00', '14:00'],
  ['6e heure', '14:00', '15:00'],
]

/** Écart entre deux cases vides : le CM2 en a six, les autres classes trois. */
const GAP = { CM2: 5, other: 10 }

/**
 * Les Palmiers. Chaque enseignant a deux classes : quand la première est avec lui,
 * la seconde est avec son collègue de l'autre langue, donc personne n'est pris deux fois.
 */
export function seedTimetable(db: MockDatabaseState) {
  const { timetable } = db
  const school = SCHOOL_A_ID
  PERIODS.forEach(([name, start_time, end_time, is_break = false], index) =>
    timetable.periods.push({
      id: deterministicUuid('ee100000', index + 1),
      school,
      name,
      start_time,
      end_time,
      is_break,
    }),
  )
  const addRoom = (name: string, capacity: number) => {
    const id = deterministicUuid('ee200000', timetable.rooms.length + 1)
    timetable.rooms.push({ id, school, name, capacity, is_active: true })
    return id
  }
  const lessons = timetable.periods.filter((p) => !p.is_break)
  const classes = db.classrooms.filter((c) => c.school === school && c.name !== 'CM2 B')
  classes.forEach((classroom, index) => {
    const room = addRoom(`Salle ${index + 1}`, 40)
    const subjects = db.subjects.filter((s) => s.classroom === classroom.id)
    const languageOf = (teacher: string) =>
      db.teachers.find((t) => t.id === teacher)!.language_section
    const byLanguage = (['FR', 'EN'] as const).map((language) =>
      subjects.filter((s) => languageOf(s.teacher) === language),
    )
    const used = [0, 0]
    const gap = classroom.name === 'CM2' ? GAP.CM2 : GAP.other
    for (let slot = 0; slot < 5 * lessons.length; slot += 1) {
      if ((slot + 3 * index) % gap === gap - 1) continue
      const side = (slot + Math.floor(slot / lessons.length) + index) % 2
      const choices = byLanguage[side]!
      if (!choices.length) continue
      timetable.entries.push({
        id: deterministicUuid('ee300000', timetable.entries.length + 1),
        school,
        subject: choices[used[side]!++ % choices.length]!.id,
        day: Math.floor(slot / lessons.length) + 1,
        period: lessons[slot % lessons.length]!.id,
        room,
      })
    }
  })
  addRoom('Bibliothèque', 25)
  seedChanges(db, classes[0]!.id)
}

/** Cette semaine, au CP1 : un cours annulé le mardi, un autre remplacé le jeudi. */
function seedChanges({ timetable, subjects, teachers }: MockDatabaseState, classroom: string) {
  const monday = mondayOf(toIsoDate(new Date()))
  const subjectOf = (id: string) => subjects.find((s) => s.id === id)!
  const own = timetable.entries.filter((e) => subjectOf(e.subject).classroom === classroom)
  const add = (entry: MockTimetableEntryRecord, change: Partial<MockTimetableChangeRecord>) =>
    timetable.changes.push({
      id: deterministicUuid('ee400000', timetable.changes.length + 1),
      entry: entry.id,
      date: addDays(monday, entry.day - 1),
      kind: 'CANCELLED',
      reason: 'Réunion pédagogique',
      created_by_name: 'Direction Palmiers',
      ...change,
    })
  add(own.filter((e) => e.day === 2)[2]!, {})
  for (const entry of own.filter((e) => e.day === 4)) {
    const busy = timetable.entries
      .filter((e) => e.day === entry.day && e.period === entry.period)
      .map((e) => subjectOf(e.subject).teacher)
    const free = teachers.find(
      (t) => t.school === entry.school && t.is_active && !busy.includes(t.id),
    )
    if (!free) continue
    add(entry, { kind: 'REPLACED', substitute: free.id, reason: 'Formation' })
    return
  }
}
