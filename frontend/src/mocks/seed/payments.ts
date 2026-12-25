import type { ClassroomDto } from '../../api/generated/schema'
import { deterministicUuid, SCHOOL_A_ID } from './constants'
import type {
  MockFeeInstallmentRecord,
  MockPaymentRecord,
  MockFeeConfigRecord,
  MockEnrollmentRecord,
  MockUserRecord,
} from './types'

interface SeedPaymentsParams {
  schoolAClassrooms: ClassroomDto[]
  feeConfigs: MockFeeConfigRecord[]
  enrollments: MockEnrollmentRecord[]
  yearAId: string
  users: MockUserRecord[]
}

/** Encaissements de la classe témoin. */
export function seedPayments({
  schoolAClassrooms,
  feeConfigs,
  enrollments,
  yearAId,
  users,
}: SeedPaymentsParams) {
  // ---- Paiements initiaux (F4) — uniquement sur CP1 (écoles A et B) ----
  const payments: MockPaymentRecord[] = []
  const feeConfigsWithPayments = new Set<string>()
  const paymentReceiptCounterBySchoolYear = new Map<string, number>()
  const paymentIdempotencyRecords = new Map<string, { payloadHash: string; paymentId: string }>()
  let paySeq = 1
  const nextPayId = () => deterministicUuid('d0000000', paySeq++)

  const nextSeedReceipt = (schoolId: string, yearNumber: number) => {
    const key = `${schoolId}:${yearNumber}`
    const current = (paymentReceiptCounterBySchoolYear.get(key) ?? 0) + 1
    paymentReceiptCounterBySchoolYear.set(key, current)
    return `EDU-${yearNumber}-${String(current).padStart(6, '0')}`
  }

  const todayIso = new Date().toISOString()
  const currentYearNumber = Number(todayIso.slice(0, 4)) || 2026
  const cp1SchoolA = schoolAClassrooms.find((c) => c.name === 'CP1')
  const cp1ConfigA = cp1SchoolA
    ? feeConfigs.find((fc) => fc.classroom === cp1SchoolA.id)
    : undefined
  if (cp1SchoolA && cp1ConfigA) {
    feeConfigsWithPayments.add(cp1ConfigA.id)
    const cp1StudentIds = enrollments
      .filter((e) => e.classroom === cp1SchoolA.id && e.academic_year === yearAId)
      .map((e) => e.student)

    const inst1 = cp1ConfigA.installments[0]!
    const inst2 = cp1ConfigA.installments[1]!
    const inst3 = cp1ConfigA.installments[2]!
    const cashierName = `${users[3]!.first_name} ${users[3]!.last_name}`.trim()

    const payment = (
      student: string,
      installment: MockFeeInstallmentRecord,
      amount: number,
      payment_method: MockPaymentRecord['payment_method'],
      note: string,
      paid_at: string,
      cancellation: Partial<MockPaymentRecord> = {},
    ): MockPaymentRecord => ({
      id: nextPayId(),
      receipt_number: nextSeedReceipt(SCHOOL_A_ID, currentYearNumber),
      school: SCHOOL_A_ID,
      academic_year: yearAId,
      classroom: cp1SchoolA.id,
      student,
      installment: installment.id,
      amount,
      payment_method,
      note,
      status: 'VALID',
      paid_at,
      recorded_by_name: cashierName,
      cancelled_at: null,
      cancelled_by_name: null,
      cancellation_reason: null,
      ...cancellation,
    })

    // Élève 1 (enfant du parent démo) : 2 tranches payées + paiement partiel aujourd'hui
    if (cp1StudentIds[0]) {
      payments.push(
        payment(
          cp1StudentIds[0],
          inst1,
          inst1.amount,
          'CASH',
          'Inscription réglée',
          '2025-09-10T09:30:00Z',
        ),
        payment(
          cp1StudentIds[0],
          inst2,
          inst2.amount,
          'MOBILE_MONEY',
          'Tranche 1 soldée',
          '2025-11-12T11:15:00Z',
        ),
        payment(
          cp1StudentIds[0],
          inst3,
          20000,
          'CASH',
          'Acompte sur la dernière tranche',
          todayIso,
        ),
      )
    }

    // Élève 2 (enfant du parent démo) : tout payé + 1 écriture annulée tracée
    if (cp1StudentIds[1]) {
      payments.push(
        payment(
          cp1StudentIds[1],
          inst1,
          inst1.amount,
          'BANK_TRANSFER',
          'Inscription',
          '2025-09-11T08:45:00Z',
        ),
        payment(cp1StudentIds[1], inst2, inst2.amount, 'CASH', 'Tranche 1', '2025-11-10T10:00:00Z'),
        payment(
          cp1StudentIds[1],
          inst3,
          15000,
          'CASH',
          'Erreur de classe saisie',
          '2026-01-14T14:20:00Z',
          {
            status: 'CANCELLED',
            cancelled_at: '2026-01-14T14:35:00Z',
            cancelled_by_name: `${users[1]!.first_name} ${users[1]!.last_name}`.trim(),
            cancellation_reason: 'Erreur de saisie caisse corrigée',
          },
        ),
        payment(cp1StudentIds[1], inst3, inst3.amount, 'CASH', 'Solde Tranche 2', todayIso),
      )
    }

    // Élève 3 : uniquement inscription payée (tranches restantes en retard)
    if (cp1StudentIds[2]) {
      payments.push(
        payment(
          cp1StudentIds[2],
          inst1,
          inst1.amount,
          'CASH',
          'Inscription',
          '2025-09-14T10:10:00Z',
        ),
      )
    }
  }

  return {
    feeConfigsWithPayments,
    todayIso,
    payments,
    nextPayId,
    nextSeedReceipt,
    currentYearNumber,
    cp1SchoolA,
    paymentReceiptCounterBySchoolYear,
    paymentIdempotencyRecords,
  }
}
