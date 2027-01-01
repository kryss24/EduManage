import { addMonths } from '../utils/months'
import { addDays, toIsoDate } from '../utils/week'
import { mockDb } from './db'
import { amountFor, inMonth, latestFirst, statementsOf, sumMinutes, thisMonth } from './payroll'
import { SCHOOL_A_ID, deterministicUuid } from './seed/constants'
import type { MockHourRecord, MockPayroll } from './seed/payroll'

const BOSS = 'Direction Palmiers'
const COLLEAGUE = 'cours assuré par un collègue'

function decide(hour: MockHourRecord, reason = '') {
  Object.assign(hour, {
    status: reason ? 'REJECTED' : 'VALIDATED',
    reason,
    decided_by: BOSS,
    decided_at: `${hour.date}T16:00:00Z`,
  })
}

/**
 * Les Palmiers. Le mois dernier : un vacataire payé, avec une heure corrigée ensuite ; un autre
 * à qui il reste trois cours à valider. Ce mois-ci : la dernière semaine reste à valider.
 */
export function seedPayroll(db: MockPayroll) {
  const month = addMonths(thisMonth(), -1)
  const recent = addDays(toIsoDate(new Date()), -7)
  const team = mockDb.teachers.filter(
    (t) => t.school === SCHOOL_A_ID && t.contract_type === 'HOURLY',
  )
  for (const [index, teacher] of team.entries()) {
    const waiting = db.hours
      .filter((h) => h.teacher === teacher.id && h.status === 'PENDING')
      .sort(latestFirst)
    const isPaid = index === 1
    const past = waiting.filter(inMonth(month))
    past.forEach((hour, rank) => {
      if (rank >= 3 || isPaid) decide(hour, rank === 8 ? COLLEAGUE : '')
    })
    waiting
      .filter((h) => h.date.startsWith(thisMonth()) && h.date < recent)
      .forEach((h) => decide(h))
    if (isPaid) payMonth(db, teacher.id, month, teacher.hourly_rate!)
  }
  const [first] = statementsOf(SCHOOL_A_ID, month).filter((row) => row.missed_minutes > 0)
  if (first) {
    db.deductions.push({
      teacher: first.teacher,
      month,
      amount: first.proposed,
      reason: 'Cours non faits et non rattrapés',
    })
  }
}

function payMonth(db: MockPayroll, teacher: string, month: string, rate: number) {
  const own = db.hours.filter((h) => h.teacher === teacher).filter(inMonth(month))
  const validated = own.filter((h) => h.status === 'VALIDATED')
  const minutes = sumMinutes(validated)
  if (!minutes) return
  const id = deterministicUuid('b1000000', 900_001)
  const paid_at = `${month}-28T10:00:00Z`
  const year = paid_at.slice(0, 4)
  const counter = `${SCHOOL_A_ID}:${year}`
  const number = (mockDb.salaryReceiptCounterBySchoolYear.get(counter) ?? 0) + 1
  mockDb.salaryReceiptCounterBySchoolYear.set(counter, number)
  const amount = amountFor(minutes, rate)
  mockDb.salaryPayments.push({
    id,
    reference: `SAL-${year}-${String(number).padStart(6, '0')}`,
    school: SCHOOL_A_ID,
    teacher,
    month,
    amount,
    payment_method: 'MOBILE_MONEY',
    note: `Salaire ${month}`,
    status: 'VALID',
    paid_at,
    recorded_by_name: 'Caisse Palmiers',
    lines: [{ kind: 'HOURS', label: 'Heures validées', minutes, rate, amount }],
  })
  own.forEach((hour) => (hour.salary = id))
  const wrong = validated.at(-1)!
  wrong.correction = { minutes: -wrong.minutes, rate, reason: COLLEAGUE, salary: null }
}
