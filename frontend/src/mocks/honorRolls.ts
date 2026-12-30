import type { ChildHonorRollDto, HonorPeriodKey, HonorRollDto } from '../api/types/honorRolls'
import { periodLabel, PERIODS_OF, sequencesOf } from '../config/honorPeriods'
import { computeProvisionalWeightedAverage } from '../utils/gradeCalculations'
import type { MockDatabaseState } from './seed/types'

type Db = MockDatabaseState

const mean = (values: number[]) =>
  Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100

const DEFAULTS = { frequency: 'TRIMESTER', min_average: 14 } as const

export const honorSettings = (db: Db, school: string) =>
  db.honorRollSettings.get(school) ?? DEFAULTS

export const currentMinimum = (db: Db, school: string, classroom: string) =>
  db.classHonorMinimums.get(classroom) ?? honorSettings(db, school).min_average

export function publishedNumbers(db: Db, classroom: string): Set<number> {
  const published = new Set(
    db.gradeWorkflows
      .filter((item) => item.classroom === classroom && item.status === 'PUBLISHED')
      .map((item) => item.sequence),
  )
  return new Set(db.sequences.filter((s) => published.has(s.id)).map((s) => s.number))
}

export const missingSequences = (period: HonorPeriodKey, published: Set<number>) =>
  sequencesOf(period).filter((number) => !published.has(number))

/** Toute la classe, du premier au dernier. */
export function classStandings(db: Db, classroom: string, period: HonorPeriodKey) {
  const coefficients = new Map(
    db.subjects.filter((s) => s.classroom === classroom).map((s) => [s.id, s.coefficient]),
  )
  const year = db.classrooms.find((c) => c.id === classroom)!.academic_year
  const sequences = sequencesOf(period).map(
    (number) => db.sequences.find((s) => s.academic_year === year && s.number === number)!.id,
  )
  const grades = db.grades.filter((g) => coefficients.has(g.subject))
  const rows = db.enrollments
    .filter((e) => e.classroom === classroom)
    .flatMap(({ student }) => {
      const averages = sequences.map((sequence) =>
        computeProvisionalWeightedAverage(
          grades
            .filter((g) => g.student === student && g.sequence === sequence)
            .map((g) => ({ value: g.value, coefficient: coefficients.get(g.subject)! })),
        ),
      )
      const known = averages.filter((average) => average !== null)
      const isEnough = period === 'AN' ? known.length > 0 : known.length === sequences.length
      return isEnough ? [{ student, average: mean(known) }] : []
    })
    .sort((a, b) => b.average - a.average)
  return rows.map((row) => ({
    ...row,
    rank: rows.findIndex((other) => other.average === row.average) + 1,
  }))
}

export const findRoll = (db: Db, classroom: string, period: HonorPeriodKey) =>
  db.honorRolls.find((roll) => roll.classroom === classroom && roll.period === period)

/** Crée les listes des périodes complètes ; celles qui existent ne changent pas. */
export function openHonorRolls(db: Db, school: string, classroom: string) {
  const published = publishedNumbers(db, classroom)
  for (const period of PERIODS_OF[honorSettings(db, school).frequency]) {
    if (missingSequences(period, published).length || findRoll(db, classroom, period)) continue
    const min_average = currentMinimum(db, school, classroom)
    db.honorRolls.push({ school, classroom, period, min_average, removals: [] })
  }
}

export function honorRollDetail(
  db: Db,
  school: string,
  classroom: string,
  wanted?: HonorPeriodKey,
): HonorRollDto {
  const room = db.classrooms.find((c) => c.id === classroom)!
  const published = publishedNumbers(db, classroom)
  const periods = PERIODS_OF[honorSettings(db, school).frequency].map((key) => ({
    key,
    label: periodLabel(key),
    is_complete: missingSequences(key, published).length === 0,
  }))
  const period =
    wanted ?? (periods.filter((item) => item.is_complete).at(-1) ?? periods[0]!).key
  const missing = missingSequences(period, published)
  const roll = findRoll(db, classroom, period)
  const standings = missing.length ? [] : classStandings(db, classroom, period)
  const honored = standings
    .filter((item) => roll && item.average >= roll.min_average)
    .map((item) => {
      const student = db.students.find((s) => s.id === item.student)!
      const { first_name, last_name, matricule, photo_url } = student
      return { ...item, first_name, last_name, matricule, photo_url }
    })
  const removalOf = (id: string) => roll?.removals.find((removal) => removal.student === id)
  const current = currentMinimum(db, school, classroom)
  return {
    classroom,
    classroom_name: room.name,
    academic_year_label: db.years.find((y) => y.id === room.academic_year)!.label,
    periods,
    period,
    period_label: periodLabel(period),
    status: missing.length ? 'WAITING' : roll ? 'READY' : 'NOT_CREATED',
    missing_sequences: missing,
    min_average: roll?.min_average ?? current,
    current_min_average: current,
    class_size: standings.length,
    entries: honored.filter((pupil) => !removalOf(pupil.student)),
    removed: honored.flatMap((pupil) => {
      const removal = removalOf(pupil.student)
      return removal ? [{ ...pupil, ...removal }] : []
    }),
  }
}

/** Du plus récent au plus ancien, sans rien dire d'un retrait. */
export function honorRollsOf(db: Db, student: string): ChildHonorRollDto[] {
  const classes = new Set(
    db.enrollments.filter((e) => e.student === student).map((e) => e.classroom),
  )
  return db.honorRolls
    .filter((roll) => classes.has(roll.classroom))
    .filter((roll) => !roll.removals.some((removal) => removal.student === student))
    .flatMap((roll) => {
      const mine = classStandings(db, roll.classroom, roll.period).find(
        (item) => item.student === student,
      )
      if (!mine || mine.average < roll.min_average) return []
      const room = db.classrooms.find((c) => c.id === roll.classroom)!
      return {
        period: roll.period,
        period_label: periodLabel(roll.period),
        sequence_numbers: sequencesOf(roll.period),
        academic_year: room.academic_year,
        academic_year_label: db.years.find((y) => y.id === room.academic_year)!.label,
        classroom_name: room.name,
        average: mine.average,
      }
    })
    .sort((a, b) => b.sequence_numbers.at(-1)! - a.sequence_numbers.at(-1)!)
}
