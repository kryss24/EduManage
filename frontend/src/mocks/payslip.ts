import type { PaidLineDto, PayslipDto } from '../api/types/payroll'
import { hoursShort } from '../utils/hours'
import { monthName } from '../utils/months'
import { mockDb } from './db'
import { amountFor, paysHoursOf, recordHours, sumMinutes, validPayment } from './payroll'
import type { MockSalaryPaymentRecord, MockTeacherRecord } from './seed'
import type { MockHourRecord } from './seed/payroll'

const inText = (month: string) => monthName(month, true).toLowerCase()

/** Heures à régler avec ce mois : les siennes, et celles d'un mois déjà payé. */
const unpaidHours = (teacher: string, month: string, hours: MockHourRecord[]) =>
  hours.filter(({ date, ...hour }) => {
    const own = date.slice(0, 7)
    return (
      hour.teacher === teacher &&
      !hour.salary &&
      (own === month || (own < month && validPayment(teacher, own)))
    )
  })

const openCorrections = (teacher: string, hours: MockHourRecord[]) =>
  hours.filter((h) => h.teacher === teacher && h.salary && h.correction && !h.correction.salary)

function hourlyLines(teacher: MockTeacherRecord, month: string, hours: MockHourRecord[]) {
  const rate = teacher.hourly_rate ?? 0
  const lines: PaidLineDto[] = []
  const validated = unpaidHours(teacher.id, month, hours).filter((h) => h.status === 'VALIDATED')
  const months = [...new Set(validated.map((h) => h.date.slice(0, 7)))].sort()
  const add = (own: string) => {
    const minutes = sumMinutes(validated.filter((h) => h.date.startsWith(own)))
    const isLate = own !== month
    lines.push({
      kind: isLate ? 'LATE_HOURS' : 'HOURS',
      label: isLate ? `Heures de ${inText(own)}, après le versement` : 'Heures validées',
      minutes,
      rate,
      amount: amountFor(minutes, rate),
    })
  }
  if (months.includes(month)) add(month)
  months.filter((own) => own !== month).forEach(add)
  const groups = new Map<string, { month: string; rate: number; minutes: number }>()
  for (const { date, correction } of openCorrections(teacher.id, hours)) {
    const { minutes, rate: paidRate } = correction!
    const key = `${date.slice(0, 7)} ${minutes < 0} ${paidRate}`
    const group = groups.get(key) ?? { month: date.slice(0, 7), rate: paidRate, minutes: 0 }
    groups.set(key, { ...group, minutes: group.minutes + minutes })
  }
  for (const { month: own, rate: paidRate, minutes } of groups.values()) {
    const sense = minutes < 0 ? 'en trop' : 'oubliées'
    lines.push({
      kind: 'CORRECTION',
      label: `Correction de ${inText(own)} : ${hoursShort(Math.abs(minutes))} ${sense}`,
      minutes,
      rate: paidRate,
      amount: amountFor(minutes, paidRate),
    })
  }
  return lines
}

function fixedLines(teacher: MockTeacherRecord, month: string): PaidLineDto[] {
  const decision = mockDb.payroll?.deductions.find(
    (d) => d.teacher === teacher.id && d.month === month,
  )
  if (!decision?.amount || !teacher.monthly_salary) return []
  const empty = { minutes: null, rate: null }
  return [
    { ...empty, kind: 'SALARY', label: 'Salaire mensuel', amount: teacher.monthly_salary },
    {
      ...empty,
      kind: 'DEDUCTION',
      label: `Retenue : ${decision.reason}`,
      amount: -decision.amount,
    },
  ]
}

export function payslipOf(teacher: MockTeacherRecord, month: string): PayslipDto {
  const hours = recordHours(teacher.school)
  const is_hourly = paysHoursOf(teacher, month)
  const lines = is_hourly ? hourlyLines(teacher, month, hours) : fixedLines(teacher, month)
  const waiting = is_hourly
    ? unpaidHours(teacher.id, month, hours).filter((h) => h.status === 'PENDING')
    : []
  return {
    month,
    is_hourly,
    lines,
    total:
      is_hourly || lines.length
        ? lines.reduce((sum, line) => sum + line.amount, 0)
        : teacher.monthly_salary,
    pending_minutes: sumMinutes(waiting),
  }
}

type Agreement = { amount: number; lines: PaidLineDto[] } | { code: string; detail: string }

/** Le montant à verser et son détail, ou le refus. */
export function agreedPay(slip: PayslipDto, wanted: number): Agreement {
  const { is_hourly, lines, total, pending_minutes } = slip
  if (pending_minutes) {
    return {
      code: 'hours_pending',
      detail: `${hoursShort(pending_minutes)} attendent encore la validation de la direction.`,
    }
  }
  if (!is_hourly && !lines.length) return { amount: wanted, lines }
  if (is_hourly && wanted !== total && total! > 0) {
    return {
      code: 'amount_changed',
      detail: 'Les heures ont changé : vérifiez le nouveau montant.',
    }
  }
  if (is_hourly && total! <= 0) {
    return { code: 'nothing_to_pay', detail: "Il n'y a rien à payer pour ce mois." }
  }
  const change = wanted - total!
  const adjustment: PaidLineDto[] = change
    ? [{ kind: 'ADJUSTMENT', label: 'Ajustement', minutes: null, rate: null, amount: change }]
    : []
  return { amount: wanted, lines: [...lines, ...adjustment] }
}

/** Fige ce que le versement règle. */
export function settle(teacher: MockTeacherRecord, { id, month }: MockSalaryPaymentRecord) {
  if (!paysHoursOf(teacher, month)) return
  const hours = mockDb.payroll!.hours
  openCorrections(teacher.id, hours).forEach((hour) => (hour.correction!.salary = id))
  unpaidHours(teacher.id, month, hours).forEach((hour) => (hour.salary = id))
}

/** Un versement annulé rend ses heures, sauf si un autre salaire les a déjà corrigées. */
export function release(id: string): { code: string; detail: string } | null {
  const hours = mockDb.payroll?.hours ?? []
  const own = hours.filter((hour) => hour.salary === id)
  const later = own.find(({ correction }) => correction?.salary && correction.salary !== id)
  if (later) {
    const { month } = mockDb.salaryPayments.find((p) => p.id === later.correction!.salary)!
    return {
      code: 'salary_corrected_later',
      detail: `Annulez d'abord le salaire de ${inText(month)}, qui corrige ce mois.`,
    }
  }
  own.forEach((hour) => Object.assign(hour, { salary: null, correction: null }))
  hours
    .filter(({ correction }) => correction?.salary === id)
    .forEach((hour) => (hour.correction!.salary = null))
  return null
}
