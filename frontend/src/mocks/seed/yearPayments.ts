import type { ClassroomDto } from '../../api/generated/schema'
import { SCHOOL_A_ID, SCHOOL_B_ID } from './constants'
import type {
  MockFeeConfigRecord,
  MockEnrollmentRecord,
  MockPaymentRecord,
  MockUserRecord,
} from './types'

interface SeedYearPaymentsParams {
  schoolAClassrooms: ClassroomDto[]
  feeConfigs: MockFeeConfigRecord[]
  feeConfigsWithPayments: Set<string>
  enrollments: MockEnrollmentRecord[]
  yearAId: string
  todayIso: string
  payments: MockPaymentRecord[]
  nextPayId: () => string
  nextSeedReceipt: (schoolId: string, yearNumber: number) => string
  users: MockUserRecord[]
  presetFeeClassesA: string[]
  cp1SchoolB: ClassroomDto | undefined
  currentYearNumber: number
  yearBId: string
}

/** Encaissements du reste de l’année. */
export function seedYearPayments({
  schoolAClassrooms,
  feeConfigs,
  feeConfigsWithPayments,
  enrollments,
  yearAId,
  todayIso,
  payments,
  nextPayId,
  nextSeedReceipt,
  users,
  presetFeeClassesA,
  cp1SchoolB,
  currentYearNumber,
  yearBId,
}: SeedYearPaymentsParams) {
  // Autres familles : versements étalés sur l'année, du dossier soldé au retard complet
  const seedYearPayments = (className: string, classIdx: number, skippedStudents: number) => {
    const classroom = schoolAClassrooms.find((c) => c.name === className)
    const config = feeConfigs.find((fc) => fc.classroom === classroom?.id)
    if (!classroom || !config) return
    feeConfigsWithPayments.add(config.id)
    const studentIds = enrollments
      .filter((e) => e.classroom === classroom.id && e.academic_year === yearAId)
      .map((e) => e.student)
    // Mois possibles de versement de chaque tranche
    const MONTHS = [
      ['2025-09', '2025-09', '2025-10'],
      ['2025-11', '2025-12', '2026-01'],
      ['2026-02', '2026-03', '2026-04', '2026-05'],
    ]
    studentIds.slice(skippedStudents).forEach((student, i) => {
      const profile = (i * 7 + classIdx * 3) % 10
      const paidInstallments = profile < 4 ? 3 : profile < 7 ? 2 : profile < 9 ? 1 : 0
      config.installments.slice(0, paidInstallments).forEach((installment, order) => {
        const months = MONTHS[order]!
        const day = String(3 + ((i * 5 + classIdx) % 24)).padStart(2, '0')
        const paidAt = `${months[(i + classIdx) % months.length]}-${day}T09:00:00Z`
        if (paidAt >= todayIso) return
        payments.push({
          id: nextPayId(),
          receipt_number: nextSeedReceipt(SCHOOL_A_ID, Number(paidAt.slice(0, 4))),
          school: SCHOOL_A_ID,
          academic_year: yearAId,
          classroom: classroom.id,
          student,
          installment: installment.id,
          amount: installment.amount,
          payment_method: 'CASH',
          note: '',
          status: 'VALID',
          paid_at: paidAt,
          recorded_by_name: `${users[3]!.first_name} ${users[3]!.last_name}`.trim(),
          cancelled_at: null,
          cancelled_by_name: null,
          cancellation_reason: null,
        })
      })
    })
  }
  presetFeeClassesA.forEach((name, idx) => seedYearPayments(name, idx, name === 'CP1' ? 3 : 0))

  const cp1ConfigB = cp1SchoolB
    ? feeConfigs.find((fc) => fc.classroom === cp1SchoolB.id)
    : undefined
  if (cp1SchoolB && cp1ConfigB) {
    feeConfigsWithPayments.add(cp1ConfigB.id)
    const cp1StudentB = enrollments.find((e) => e.classroom === cp1SchoolB.id)?.student
    if (cp1StudentB && cp1ConfigB.installments[0]) {
      payments.push({
        id: nextPayId(),
        receipt_number: nextSeedReceipt(SCHOOL_B_ID, currentYearNumber),
        school: SCHOOL_B_ID,
        academic_year: yearBId,
        classroom: cp1SchoolB.id,
        student: cp1StudentB,
        installment: cp1ConfigB.installments[0].id,
        amount: cp1ConfigB.installments[0].amount,
        payment_method: 'CASH',
        note: 'Inscription École B',
        status: 'VALID',
        paid_at: todayIso,
        recorded_by_name: `${users[5]!.first_name} ${users[5]!.last_name}`.trim(),
        cancelled_at: null,
        cancelled_by_name: null,
        cancellation_reason: null,
      })
    }
  }
}
