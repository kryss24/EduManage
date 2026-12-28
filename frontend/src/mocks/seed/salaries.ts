import { SCHOOL_A_ID, deterministicUuid } from './constants'
import type { MockSalaryPaymentRecord, MockTeacherRecord, MockUserRecord } from './types'

interface SeedSalariesParams {
  todayIso: string
  teachers: MockTeacherRecord[]
  currentYearNumber: number
  users: MockUserRecord[]
}

/** Salaires versés. */
export function seedSalaries({ todayIso, teachers, currentYearNumber, users }: SeedSalariesParams) {
  const currentMonth = todayIso.slice(0, 7)
  const salaryReceiptCounterBySchoolYear = new Map<string, number>()
  const salaryIdempotencyRecords = new Map<string, { payloadHash: string; paymentId: string }>()
  const salaryPayments: MockSalaryPaymentRecord[] = []
  const firstFrTeacherA = teachers.find((t) => t.school === SCHOOL_A_ID)
  if (firstFrTeacherA) {
    salaryReceiptCounterBySchoolYear.set(`${SCHOOL_A_ID}:${currentYearNumber}`, 1)
    salaryPayments.push({
      id: deterministicUuid('b1000000', 1),
      reference: `SAL-${currentYearNumber}-000001`,
      school: SCHOOL_A_ID,
      teacher: firstFrTeacherA.id,
      month: currentMonth,
      amount: firstFrTeacherA.monthly_salary ?? 145000,
      payment_method: 'BANK_TRANSFER',
      note: `Salaire ${currentMonth}`,
      status: 'VALID',
      paid_at: todayIso,
      recorded_by_name: `${users[3]!.first_name} ${users[3]!.last_name}`.trim(),
    })
  }

  // Salaires de l'année pour trois enseignants
  const paidTeachersA = teachers.filter((t) => t.school === SCHOOL_A_ID).slice(0, 3)
  const salaryMonths = ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01']
    .concat(['2026-02', '2026-03', '2026-04', '2026-05', '2026-06'])
    .filter((month) => month < currentMonth)
  for (const month of salaryMonths) {
    for (const teacher of paidTeachersA) {
      const key = `${SCHOOL_A_ID}:${month.slice(0, 4)}`
      const number = (salaryReceiptCounterBySchoolYear.get(key) ?? 0) + 1
      salaryReceiptCounterBySchoolYear.set(key, number)
      salaryPayments.push({
        id: deterministicUuid('b1000000', salaryPayments.length + 1),
        reference: `SAL-${month.slice(0, 4)}-${String(number).padStart(6, '0')}`,
        school: SCHOOL_A_ID,
        teacher: teacher.id,
        month,
        amount: teacher.monthly_salary ?? 145000,
        payment_method: 'BANK_TRANSFER',
        note: `Salaire ${month}`,
        status: 'VALID',
        paid_at: `${month}-28T10:00:00Z`,
        recorded_by_name: `${users[3]!.first_name} ${users[3]!.last_name}`.trim(),
      })
    }
  }

  // Un versement annulé puis refait, pour montrer le motif à l'enseignant
  const redone = salaryPayments.find(
    (p) => p.teacher === firstFrTeacherA?.id && p.month === '2025-11',
  )
  if (redone) {
    const number = (salaryReceiptCounterBySchoolYear.get(`${SCHOOL_A_ID}:2025`) ?? 0) + 1
    salaryReceiptCounterBySchoolYear.set(`${SCHOOL_A_ID}:2025`, number)
    salaryPayments.push({
      ...redone,
      id: deterministicUuid('b1000000', salaryPayments.length + 1),
      reference: `SAL-2025-${String(number).padStart(6, '0')}`,
      status: 'CANCELLED',
      paid_at: '2025-11-25T10:00:00Z',
      cancelled_at: '2025-11-26T09:00:00Z',
      cancelled_by_name: redone.recorded_by_name,
      cancellation_reason: 'Erreur de numéro',
    })
  }

  return { salaryPayments, salaryReceiptCounterBySchoolYear, salaryIdempotencyRecords }
}
