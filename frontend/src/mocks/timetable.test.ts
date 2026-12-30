import { expect, it } from 'vitest'
import { addDays, mondayOf, toIsoDate, weekLabel, weekday } from '../utils/week'
import { mockDb } from './db'
import { SCHOOL_A_ID } from './seed/constants'
import { clashOn, entriesOf, weekOf, weeklyClash } from './timetable'

it('ne place personne à deux endroits', () => {
  const entries = entriesOf(SCHOOL_A_ID)
  expect(entries.length).toBeGreaterThan(100)
  for (const entry of entries) {
    expect(weeklyClash(SCHOOL_A_ID, entry, entry, entry.id)).toBeNull()
  }
})

it('montre cette semaine un cours annulé et un autre remplacé par quelqu’un de libre', () => {
  const cp1 = mockDb.classrooms.find((c) => c.school === SCHOOL_A_ID && c.name === 'CP1')!
  const today = toIsoDate(new Date())
  const { lessons } = weekOf(SCHOOL_A_ID, { kind: 'classroom', id: cp1.id }, today)
  const changed = lessons.filter((l) => l.seen.status !== 'PLANNED')
  expect(changed.map((l) => l.seen.status)).toEqual(['CANCELLED', 'REPLACED'])
  const { seen, substitute, teacher } = changed[1]!
  const entry = entriesOf(SCHOOL_A_ID).find((e) => e.id === seen.entry)!
  expect(substitute).not.toBe(teacher)
  const wanted = { ...entry, teacher: substitute! }
  expect(clashOn(SCHOOL_A_ID, seen.date, seen.period, wanted, entry.id)).toBeNull()
})

it('compte les jours sans dépendre du fuseau horaire', () => {
  expect(weekday('2027-01-17')).toBe(7)
  expect(mondayOf('2027-01-17')).toBe('2027-01-11')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(weekLabel('2027-01-11', '2027-01-15')).toBe('Semaine du 11 au 15 janvier 2027')
  expect(weekLabel('2026-12-28', '2027-01-01')).toBe(
    'Semaine du 28 décembre 2026 au 1er janvier 2027',
  )
})
