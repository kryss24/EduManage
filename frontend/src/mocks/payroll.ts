import type {
  HourCause,
  HourDto,
  HourStatus,
  OwnHourDto,
  StatementDto,
  TeacherHoursDto,
} from '../api/types/payroll'
import { addMonths } from '../utils/months'
import { toIsoDate } from '../utils/week'
import { mockDb } from './db'
import { seedPayroll } from './payrollDemo'
import { arrivalProblem, evidenceReader, hourCause, isOver, lessonsOfMonth } from './payrollLessons'
import { getMockSchoolSettings } from './schoolSettings'
import type { MockTeacherRecord } from './seed'
import type { MockHourRecord } from './seed/payroll'

export const CAUSE_LABELS: Record<HourCause, string> = {
  '': '',
  BEFORE_START: "Le pointage n'était pas encore en route.",
  NO_CHECK_IN: 'Aucun pointage.',
  ABSENT: 'Enseignant noté absent.',
  TOO_LATE: 'Arrivée trop tardive.',
  NO_ROLL_CALL: "L'appel n'a pas été terminé.",
}

export const thisMonth = () => toIsoDate(new Date()).slice(0, 7)

/** Le pointage de démonstration est en route depuis le mois dernier. */
export const isTracked = (school: string, month: string) =>
  getMockSchoolSettings(school).check_in_enabled && month >= addMonths(thisMonth(), -1)

export const hasHourlyPay = (school: string) =>
  mockDb.schools.find((s) => s.id === school)!.plan === 'PREMIUM'

export const paysHoursOf = (teacher: MockTeacherRecord, month: string) =>
  teacher.contract_type === 'HOURLY' &&
  hasHourlyPay(teacher.school) &&
  isTracked(teacher.school, month)

/** Cours terminés des vacataires : relevés à chaque lecture, comme sur le serveur. */
export function recordHours(school: string): MockHourRecord[] {
  const isFirst = !mockDb.payroll
  const db = (mockDb.payroll ??= { hours: [], deductions: [] })
  if (!hasHourlyPay(school) || !isTracked(school, thisMonth())) return []
  const hourly = new Set(
    mockDb.teachers.filter((t) => t.contract_type === 'HOURLY').map(({ id }) => id),
  )
  const read = evidenceReader(school)
  const key = (row: { teacher: string; date: string; start_time: string }) =>
    `${row.teacher} ${row.date} ${row.start_time}`
  const known = new Map(db.hours.map((hour) => [key(hour), hour]))
  for (const month of [addMonths(thisMonth(), -1), thisMonth()]) {
    for (const lesson of lessonsOfMonth(school, month)) {
      if (!hourly.has(lesson.teacher) || !isOver(lesson)) continue
      const { isAbsent, ...evidence } = read(lesson)
      const cause = hourCause(school, lesson, { ...evidence, isAbsent })
      const state = { ...evidence, status: statusFor(cause), cause }
      const kept = known.get(key(lesson))
      if (!kept) db.hours.push({ ...newHour(school), ...lesson, ...state })
      else if (!kept.decided_at && !kept.salary) Object.assign(kept, state)
    }
  }
  if (isFirst) seedPayroll(db)
  return db.hours.filter((hour) => hour.school === school)
}

const statusFor = (cause: HourCause): HourStatus => (cause ? 'NOT_COUNTED' : 'PENDING')

const newHour = (school: string) => ({
  id: crypto.randomUUID(),
  school,
  reason: '',
  decided_by: null,
  decided_at: null,
  salary: null,
  correction: null,
})

export const inMonth = (month: string) => (row: { date: string }) => row.date.startsWith(month)

export function summaryOf(
  teacher: MockTeacherRecord,
  month: string,
  hours: MockHourRecord[],
): TeacherHoursDto {
  const own = hours.filter((h) => h.teacher === teacher.id).filter(inMonth(month))
  const total = (status: HourStatus) => sumMinutes(own.filter((h) => h.status === status))
  const validated = total('VALIDATED')
  return {
    teacher: teacher.id,
    name: `${teacher.first_name} ${teacher.last_name}`,
    hourly_rate: teacher.hourly_rate ?? null,
    pending_minutes: total('PENDING'),
    validated_minutes: validated,
    rejected_minutes: total('REJECTED'),
    uncounted_minutes: total('NOT_COUNTED'),
    validated_amount: amountFor(validated, teacher.hourly_rate ?? 0),
    paid_at: validPayment(teacher.id, month)?.paid_at ?? null,
  }
}

export const sumMinutes = (rows: { minutes: number }[]) =>
  rows.reduce((sum, row) => sum + row.minutes, 0)

/** Au franc le plus proche. */
export const amountFor = (minutes: number, rate: number) =>
  Math.sign(minutes) * Math.round((Math.abs(minutes) * rate) / 60)

export const validPayment = (teacher: string, month: string) =>
  mockDb.salaryPayments.find(
    (p) => p.teacher === teacher && p.month === month && p.status === 'VALID',
  )

/** Ce que l'enseignant lit : ni le pointage, ni le nom de la personne qui décide. */
export function ownHour(hour: MockHourRecord): OwnHourDto {
  const { correction } = hour
  return {
    id: hour.id,
    date: hour.date,
    start_time: hour.start_time,
    end_time: hour.end_time,
    minutes: hour.minutes,
    subject_name: hour.subject_name,
    classroom_name: hour.classroom_name,
    room_name: hour.room_name,
    status: hour.status,
    cause: hour.cause,
    cause_label: CAUSE_LABELS[hour.cause],
    reason: hour.reason,
    is_paid: Boolean(hour.salary),
    correction: correction && {
      minutes: correction.minutes,
      reason: correction.reason,
      is_paid: Boolean(correction.salary),
    },
  }
}

export const describeHour = (hour: MockHourRecord): HourDto => ({
  ...ownHour(hour),
  arrived_at: hour.arrived_at,
  late_minutes: hour.late_minutes,
  wrong_room: hour.wrong_room,
  roll_call_at: hour.roll_call_at,
  decided_by: hour.decided_by,
  decided_at: hour.decided_at,
})

/** Du plus récent au plus ancien. */
export const latestFirst = (a: MockHourRecord, b: MockHourRecord) =>
  b.date.localeCompare(a.date) || b.start_time.localeCompare(a.start_time)

/** Permanents du mois : cours non faits, retards et retenue proposée. */
export function statementsOf(school: string, month: string): StatementDto[] {
  const read = evidenceReader(school)
  const lessons = lessonsOfMonth(school, month)
  const { suggest_deductions } = getMockSchoolSettings(school)
  return mockDb.teachers
    .filter((t) => t.school === school && t.is_active && t.contract_type !== 'HOURLY')
    .sort((a, b) => a.last_name.localeCompare(b.last_name, 'fr'))
    .map((teacher) => {
      const own = lessons.filter((lesson) => lesson.teacher === teacher.id)
      const over = own.filter(isOver).map((lesson) => ({ lesson, evidence: read(lesson) }))
      const missed = over.flatMap(({ lesson, evidence }) => {
        const cause = arrivalProblem(lesson, evidence)
        return cause ? [{ ...lesson, cause_label: CAUSE_LABELS[cause] }] : []
      })
      const late = over
        .filter(({ evidence }) => evidence.late_minutes > 0)
        .map(({ lesson, evidence }) => ({
          date: lesson.date,
          start_time: lesson.start_time,
          late_minutes: evidence.late_minutes,
        }))
      const [planned, lost] = [sumMinutes(own), sumMinutes(missed)]
      const salary = teacher.monthly_salary
      const decision = mockDb.payroll?.deductions.find(
        (d) => d.teacher === teacher.id && d.month === month,
      )
      return {
        teacher: teacher.id,
        name: `${teacher.first_name} ${teacher.last_name}`,
        monthly_salary: salary,
        planned_minutes: planned,
        missed_minutes: lost,
        late_minutes: late.reduce((sum, row) => sum + row.late_minutes, 0),
        missed: missed.map((lesson) => ({
          date: lesson.date,
          start_time: lesson.start_time,
          minutes: lesson.minutes,
          subject_name: lesson.subject_name,
          classroom_name: lesson.classroom_name,
          cause_label: lesson.cause_label,
        })),
        late,
        proposed:
          suggest_deductions && salary && planned ? Math.round((salary * lost) / planned) : 0,
        deduction: decision?.amount ?? null,
        deduction_reason: decision?.reason ?? '',
        is_paid: Boolean(validPayment(teacher.id, month)),
      }
    })
}
