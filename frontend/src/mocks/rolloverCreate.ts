import type { OutcomeCounts, YearCreatedDto } from '../api/types/yearPlans'
import { feeRows, teacherFor } from '../features/newYear/answers'
import { mockDb, nextMockUuid } from './db'
import { countOutcomes, planView, pupilsOf, shiftYear, targetsOf } from './rollover'
import type { MockTeacherRecord } from './seed'
import type { MockVacantPost, MockYearPlan } from './seed/yearPlans'

const stamps = () => {
  const now = new Date().toISOString()
  return { created_at: now, updated_at: now }
}

const subjectsOf = ({ source, section }: Pick<MockVacantPost, 'source' | 'section'>) =>
  mockDb.subjects.filter(
    (s) =>
      s.classroom === source &&
      mockDb.teachers.find((t) => t.id === s.teacher)?.language_section === section,
  )

/** Recopie les matières et les cours d'un poste. Renvoie les cours tombant à la même heure. */
function copyPost(post: MockVacantPost, teacher: string): number {
  const { entries } = mockDb.timetable
  const year = mockDb.classrooms.find((c) => c.id === post.classroom)!.academic_year
  const rooms = new Map(mockDb.classrooms.map((c) => [c.id, c.academic_year]))
  const isTaken = (day: number, period: string) =>
    entries.some((e) => {
      const subject = mockDb.subjects.find((s) => s.id === e.subject)!
      return (
        e.day === day &&
        e.period === period &&
        rooms.get(subject.classroom) === year &&
        (subject.teacher === teacher || subject.classroom === post.classroom)
      )
    })
  let skipped = 0
  for (const old of subjectsOf(post)) {
    const id = nextMockUuid('dddddddd')
    mockDb.subjects.push({ ...old, ...stamps(), id, classroom: post.classroom, teacher })
    if (!post.with_lessons) continue
    for (const entry of entries.filter((e) => e.subject === old.id)) {
      if (isTaken(entry.day, entry.period)) skipped += 1
      else entries.push({ ...entry, id: nextMockUuid('ee300000'), subject: id })
    }
  }
  return skipped
}

/** Un enseignant arrive sur un poste à pourvoir : ce qui l'attendait revient. */
export function fillVacancy(classroom: string, teacher: MockTeacherRecord) {
  const post = mockDb.vacantPosts.find(
    (p) => p.classroom === classroom && p.section === teacher.language_section,
  )
  if (!post) return
  mockDb.vacantPosts = mockDb.vacantPosts.filter((p) => p !== post)
  copyPost(post, teacher.id)
}

export const describeVacancy = (post: MockVacantPost) => {
  const subjects = subjectsOf(post)
  const ids = new Set(subjects.map((s) => s.id))
  return {
    classroom: post.classroom,
    classroom_name: mockDb.classrooms.find((c) => c.id === post.classroom)!.name,
    section: post.section,
    subjects_count: subjects.length,
    lessons_count: post.with_lessons
      ? mockDb.timetable.entries.filter((e) => ids.has(e.subject)).length
      : 0,
  }
}

/** Réinscrit les élèves décidés qui ne le sont pas encore. */
export function enrollDecided(plan: MockYearPlan): OutcomeCounts & { enrolled: number } {
  const pupils = pupilsOf(plan)
  const waiting = pupils.filter((p) => p.target && !p.is_enrolled)
  for (const pupil of waiting) {
    mockDb.enrollments.push({
      id: nextMockUuid('bbbbbbbb'),
      school: plan.school,
      student: pupil.student,
      classroom: pupil.target,
      academic_year: plan.year!,
    })
  }
  return { enrolled: waiting.length, ...countOutcomes(pupils) }
}

function createClasses(plan: MockYearPlan, year: string): Map<string, string> {
  const created = new Map<string, string>()
  for (const item of targetsOf(plan)) {
    const id = nextMockUuid('55555555')
    created.set(item.key, id)
    mockDb.classrooms.push({
      id,
      school: plan.school,
      academic_year: year,
      academic_year_label: plan.answers.label,
      level: item.level,
      level_name: mockDb.levels.find((l) => l.id === item.level)!.name,
      name: item.name.trim(),
      students_count: 0,
      capacity: item.capacity,
      subjects_count: 0,
      ...stamps(),
    })
  }
  return created
}

function fillClasses(plan: MockYearPlan, created: Map<string, string>): number {
  const { answers } = plan
  let skipped = 0
  for (const item of targetsOf(plan)) {
    const classroom = created.get(item.key)!
    for (const section of ['FR', 'EN'] as const) {
      const teacher = teacherFor(answers, item.key, section)
      if (teacher) {
        const id = nextMockUuid('aaaaaaaa')
        mockDb.classroomTeachers.push({ id, school: plan.school, classroom, teacher, section })
      }
      if (!item.source || !answers.keep_subjects) continue
      const post: MockVacantPost = {
        school: plan.school,
        classroom,
        source: item.source,
        section,
        with_lessons: answers.keep_timetable,
      }
      if (teacher) skipped += copyPost(post, teacher)
      else if (subjectsOf(post).length > 0) mockDb.vacantPosts.push(post)
    }
  }
  return skipped
}

function createFees(plan: MockYearPlan, year: string, created: Map<string, string>) {
  const { answers } = plan
  if (answers.fees === 'LATER') return
  for (const row of feeRows(planView(plan), answers)) {
    const source = answers.classes.find((c) => c.key === row.key)!.source
    const old = mockDb.feeConfigs.find((f) => f.classroom === source)!
    let left = row.after
    mockDb.feeConfigs.push({
      id: nextMockUuid('f0000000'),
      school: plan.school,
      academic_year: year,
      classroom: created.get(row.key)!,
      total_amount: row.after,
      installments: old.installments.map((item, index) => {
        const isLast = index === old.installments.length - 1
        const part = Math.floor((row.after * item.amount) / row.before / 100) * 100
        const amount = isLast ? left : part
        left -= amount
        return {
          ...item,
          id: nextMockUuid('f1000000'),
          amount,
          due_date: answers.shift_due_dates ? shiftYear(item.due_date) : answers.due_dates[index]!,
        }
      }),
      ...stamps(),
    })
  }
}

export function createYear(plan: MockYearPlan): YearCreatedDto {
  const { answers, school } = plan
  const id = nextMockUuid('22222222')
  const { label, start_date, end_date } = answers
  const flags = { is_active: false, is_archived: false, debts_waived: false }
  mockDb.years.push({ id, school, label, start_date, end_date, ...flags, ...stamps() })
  if (answers.keep_sequences) {
    answers.sequences.forEach((dates, index) =>
      mockDb.sequences.push({
        id: nextMockUuid('33333333'),
        school,
        academic_year: id,
        number: index + 1,
        trimester: Math.floor(index / 2) + 1,
        ...dates,
        ...stamps(),
      }),
    )
  }
  const created = createClasses(plan, id)
  const skipped = fillClasses(plan, created)
  createFees(plan, id, created)
  if (!answers.keep_debts) mockDb.years.find((y) => y.id === plan.source_year)!.debts_waived = true

  const source = new Map(targetsOf(plan).map((item) => [created.get(item.key)!, item.source]))
  plan.decisions.forEach((decision, student) => {
    const target = decision.target && (created.get(decision.target) ?? '')
    const outcome = decision.target && !target ? 'UNDECIDED' : decision.outcome
    plan.decisions.set(student, { ...decision, outcome, target })
  })
  Object.assign(plan, { year: id, sources: source })
  if (answers.promotion === 'NOW') enrollDecided(plan)
  if (answers.activate) {
    for (const year of mockDb.years) {
      if (year.school === school) year.is_active = year.id === id
    }
  }
  return { year: id, label, is_active: answers.activate, skipped_lessons: skipped }
}
