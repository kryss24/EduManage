import type {
  Outcome,
  OutcomeCounts,
  PlanPupilDto,
  PlanRowDto,
  YearPlanDto,
} from '../api/types/yearPlans'
import { feeRows, installmentsNeeded, keptClasses } from '../features/newYear/answers'
import { mockDb } from './db'
import { computeStudentTuition } from './handlers/payments/helpers'
import { getMockSchoolSettings } from './schoolSettings'
import type { MockYearPlan } from './seed/yearPlans'

const yearOf = (id: string) => mockDb.years.find((y) => y.id === id)!

export function shiftYear(iso: string): string {
  const moved = `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`
  return moved.endsWith('-02-29') ? moved.replace(/29$/, '28') : moved
}

const shifted = ({ start_date, end_date }: { start_date: string; end_date: string }) => ({
  start_date: shiftYear(start_date),
  end_date: shiftYear(end_date),
})

const levelsOf = (school: string) =>
  mockDb.levels.filter((l) => l.school === school).sort((a, b) => a.order - b.order)

/** Classes d'une année, du niveau le plus bas au plus haut. */
export function classesOf(year: string) {
  const order = (level: string) => mockDb.levels.find((l) => l.id === level)?.order ?? 0
  return mockDb.classrooms
    .filter((c) => c.academic_year === year)
    .sort((a, b) => order(a.level) - order(b.level) || a.name.localeCompare(b.name, 'fr'))
}

/** La réponse conseillée à chaque question. */
export function defaultAnswers(school: string, source: string): MockYearPlan['answers'] {
  const dates = shifted(yearOf(source))
  const sequences = mockDb.sequences
    .filter((s) => s.academic_year === source)
    .sort((a, b) => a.number - b.number)
    .map(shifted)
  const classes = classesOf(source)
  const active = new Set(mockDb.teachers.filter((t) => t.is_active).map((t) => t.id))
  return {
    label: `${dates.start_date.slice(0, 4)}-${dates.end_date.slice(0, 4)}`,
    ...dates,
    keep_sequences: sequences.length === 6,
    sequences: sequences.length === 6 ? sequences : [],
    keep_classes: true,
    classes: classes.map(({ id, name, level, capacity }) => ({
      key: id,
      source: id,
      name,
      level,
      capacity: capacity ?? null,
      kept: true,
    })),
    keep_subjects: true,
    keep_teachers: true,
    posts: classes.flatMap(({ id }) =>
      (['FR', 'EN'] as const).map((section) => {
        const post = mockDb.classroomTeachers.find(
          (p) => p.classroom === id && p.section === section,
        )
        return {
          classroom: id,
          section,
          teacher: post && active.has(post.teacher) ? post.teacher : null,
        }
      }),
    ),
    keep_timetable: true,
    fees: 'SAME',
    raise_value: 0,
    raise_unit: 'PERCENT',
    fee_amounts: [],
    shift_due_dates: true,
    due_dates: [],
    keep_debts: true,
    promotion: 'NOW',
    pass_average: getMockSchoolSettings(school).pass_threshold,
    below: 'REPEAT',
    spread: 'GROUPS',
    last_level: 'LEAVE',
    unpaid: 'ENROLL',
    activate: false,
  }
}

interface Target {
  key: string
  name: string
  level: string
  capacity: number | null
  source: string | null
}

export function targetsOf(plan: MockYearPlan): Target[] {
  if (!plan.year) return keptClasses(plan.answers)
  return classesOf(plan.year).map(({ id, name, level, capacity }) => ({
    key: id,
    name,
    level,
    capacity: capacity ?? null,
    source: plan.sources.get(id) ?? null,
  }))
}

/**
 * La démonstration s'arrête à la cinquième séquence. Pour montrer le passage des élèves,
 * l'année y est comptée comme finie, sauf pour deux élèves par classe.
 */
function annualOf(student: string, position: number) {
  const marks = mockDb.grades.filter((g) => g.student === student)
  const sum = marks.reduce((total, { value }) => total + value, 0)
  const count = marks.length === 0 ? 0 : position === 4 || position === 11 ? 4 : 6
  return { average: count === 6 ? Math.round((sum / marks.length) * 100) / 100 : null, count }
}

const groupOf = (name: string, level: string) => name.replace(level, '').trim().toLowerCase()

/** Classe suivante, ou rien quand la direction doit choisir. */
function nextClass(plan: MockYearPlan, from: { level: string; name: string }, taken: Counter) {
  const levels = levelsOf(plan.school)
  const index = levels.findIndex(({ id }) => id === from.level)
  const next = levels[index + 1]
  const choices = targetsOf(plan).filter((t) => t.level === next?.id)
  if (!next || choices.length === 0) return ''
  const { spread } = plan.answers
  if (spread === 'BALANCE') {
    return choices.reduce((a, b) => ((taken[b.key] ?? 0) < (taken[a.key] ?? 0) ? b : a)).key
  }
  const isAlone = classesOf(plan.source_year).filter((c) => c.level === from.level).length === 1
  if (choices.length === 1 && isAlone) return choices[0]!.key
  if (spread === 'MANUAL') return ''
  const group = groupOf(from.name, levels[index]!.name)
  return choices.find((t) => groupOf(t.name, next.name) === group)?.key ?? ''
}

type Counter = Record<string, number>
type Proposal = { outcome: Outcome; target: string }
const UNDECIDED: Proposal = { outcome: 'UNDECIDED', target: '' }

export type MockPupil = PlanPupilDto & { classroom: string }

/** Chaque élève de l'année de départ, avec sa décision : la règle, ou le choix de la direction. */
export function pupilsOf(plan: MockYearPlan): MockPupil[] {
  const targets = targetsOf(plan)
  const lastLevel = levelsOf(plan.school).at(-1)?.id
  const { answers } = plan
  const taken: Counter = {}
  return classesOf(plan.source_year).flatMap((room) => {
    const students = mockDb.enrollments
      .filter((e) => e.classroom === room.id)
      .map((e) => mockDb.students.find((s) => s.id === e.student)!)
      .sort((a, b) =>
        `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`, 'fr'),
      )
    const propose = (average: number | null, debt: number): Proposal => {
      if (average === null || (debt > 0 && answers.unpaid === 'HOLD')) return UNDECIDED
      if (average < answers.pass_average) {
        const same = targets.find((t) => t.source === room.id)
        return same && answers.below === 'REPEAT'
          ? { outcome: 'REPEATS', target: same.key }
          : UNDECIDED
      }
      if (room.level === lastLevel) {
        return answers.last_level === 'LEAVE' ? { outcome: 'LEAVES', target: '' } : UNDECIDED
      }
      const target = nextClass(plan, room, taken)
      return target ? { outcome: 'ADMITTED', target } : UNDECIDED
    }
    return students.map((student, position) => {
      const { average, count } = annualOf(student.id, position)
      const debt =
        computeStudentTuition(plan.school, student.id, plan.source_year)?.total_remaining ?? 0
      const chosen = plan.decisions.get(student.id)
      const isLost = chosen?.target && !targets.some((t) => t.key === chosen.target)
      const enrolled = plan.year
        ? mockDb.enrollments.find((e) => e.student === student.id && e.academic_year === plan.year)
        : undefined
      const decided = isLost ? UNDECIDED : (chosen ?? propose(average, debt))
      const level = targets.find((t) => t.key === enrolled?.classroom)?.level
      const shown: Proposal = enrolled
        ? { outcome: level === room.level ? 'REPEATS' : 'ADMITTED', target: enrolled.classroom }
        : decided
      if (shown.target) taken[shown.target] = (taken[shown.target] ?? 0) + 1
      return {
        student: student.id,
        first_name: student.first_name,
        last_name: student.last_name,
        average,
        sequences_count: count,
        debt,
        outcome: shown.outcome,
        target: shown.target,
        reason: chosen?.reason ?? '',
        is_custom: Boolean(chosen),
        is_enrolled: Boolean(enrolled),
        classroom: room.id,
      }
    })
  })
}

export function countOutcomes(pupils: MockPupil[]): OutcomeCounts {
  const count = (outcome: Outcome) => pupils.filter((p) => p.outcome === outcome).length
  return {
    admitted: count('ADMITTED'),
    repeats: count('REPEATS'),
    leaves: count('LEAVES'),
    undecided: count('UNDECIDED'),
  }
}

/** Classes trop petites pour les élèves attendus. */
export function crowded(plan: MockYearPlan, pupils: MockPupil[]): string[] {
  return targetsOf(plan).flatMap(({ key, name, capacity }) => {
    const count = pupils.filter((p) => p.target === key).length
    return capacity !== null && count > capacity
      ? [`${name} : ${count} élèves pour ${capacity} places.`]
      : []
  })
}

function blockersOf(plan: MockYearPlan, view: YearPlanDto, pupils: MockPupil[]) {
  const { answers } = plan
  const found: YearPlanDto['blockers'] = []
  const add = (step: number, message: string) => found.push({ step, message })
  const others = mockDb.years.filter((y) => y.school === plan.school)
  if (others.some((y) => y.label === answers.label)) {
    add(1, `L'année « ${answers.label} » existe déjà.`)
  }
  if (answers.end_date <= answers.start_date) {
    add(1, "La fin de l'année doit venir après son début.")
  } else if (
    others.some((y) => y.start_date <= answers.end_date && y.end_date >= answers.start_date)
  ) {
    add(1, 'Ces dates chevauchent une autre année scolaire.')
  }
  const names = keptClasses(answers).map(({ name }) => name.trim().toLowerCase())
  if (answers.keep_classes && names.length === 0) add(2, 'Gardez au moins une classe.')
  if (names.includes('')) add(2, 'Donnez un nom à chaque classe.')
  else if (new Set(names).size < names.length) add(2, 'Deux classes portent le même nom.')
  const needed = answers.fees === 'LATER' ? 0 : installmentsNeeded(view, answers)
  if (!answers.shift_due_dates && answers.due_dates.length < needed) {
    add(4, 'Indiquez la date de chaque tranche.')
  }
  if (feeRows(view, answers).some((row) => row.after <= 0)) add(4, 'Un montant est trop petit.')
  if (answers.promotion === 'NOW') crowded(plan, pupils).forEach((text) => add(5, text))
  return found
}

function sourceClass(year: string, { id, name }: { id: string; name: string }) {
  const config = mockDb.feeConfigs.find((f) => f.classroom === id && f.academic_year === year)
  const section = (teacher: string) =>
    mockDb.teachers.find((t) => t.id === teacher)?.language_section
  const subjects = mockDb.subjects.filter((s) => s.classroom === id)
  const inSection = (wanted: 'FR' | 'EN') => subjects.filter((s) => section(s.teacher) === wanted)
  const lessons = (wanted: 'FR' | 'EN') => {
    const ids = new Set(inSection(wanted).map((s) => s.id))
    return mockDb.timetable.entries.filter((e) => ids.has(e.subject)).length
  }
  return {
    id,
    name,
    fee_total: config?.total_amount ?? null,
    installments_count: config?.installments.length ?? 0,
    fr_subjects: inSection('FR').length,
    en_subjects: inSection('EN').length,
    fr_lessons: lessons('FR'),
    en_lessons: lessons('EN'),
  }
}

export function planView(plan: MockYearPlan): YearPlanDto {
  const pupils = pupilsOf(plan)
  const debtors = pupils.filter((p) => p.debt > 0)
  const classes = classesOf(plan.source_year)
  const rooms = new Set(classes.map(({ id }) => id))
  const working = new Set(
    mockDb.classroomTeachers.filter((p) => rooms.has(p.classroom)).map((p) => p.teacher),
  )
  const teachers = mockDb.teachers.filter((t) => t.school === plan.school)
  const fullName = (t: { first_name: string; last_name: string }) =>
    `${t.first_name} ${t.last_name}`
  const view: YearPlanDto = {
    id: plan.id,
    year: plan.year,
    step: plan.step,
    source_label: yearOf(plan.source_year).label,
    answers: plan.answers,
    levels: levelsOf(plan.school).map(({ id, name }) => ({ id, name })),
    teachers: teachers
      .filter((t) => t.is_active)
      .map((t) => ({ id: t.id, name: fullName(t), section: t.language_section })),
    source_classes: classes.map((room) => sourceClass(plan.source_year, room)),
    inactive_teachers: teachers.filter((t) => !t.is_active && working.has(t.id)).map(fullName),
    debts: {
      students_count: debtors.length,
      amount: debtors.reduce((total, { debt }) => total + debt, 0),
    },
    pupils: countOutcomes(pupils),
    blockers: [],
  }
  return { ...view, blockers: plan.year ? [] : blockersOf(plan, view, pupils) }
}

export const planRow = (plan: MockYearPlan): PlanRowDto => ({
  id: plan.id,
  label: plan.year ? yearOf(plan.year).label : plan.answers.label,
  source_year: plan.source_year,
  year: plan.year,
  step: plan.step,
  waiting_count: pupilsOf(plan).filter((p) => !p.is_enrolled && p.outcome !== 'LEAVES').length,
  created_at: plan.created_at,
  updated_at: plan.updated_at,
})
