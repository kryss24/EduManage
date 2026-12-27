import type {
  PaymentMethod,
  PaymentTransactionDto,
  StudentTuitionDetailDto,
  PaymentInstallmentStatusDto,
} from '../../../api/types/payments'
import {
  getLocalDateInTimezone,
  classifyInstallmentStatus,
  classifyOverallTuitionStatus,
} from '../../../utils/paymentStatus'
import { mockDb } from '../../db'
import { getMockSchoolSettings } from '../../schoolSettings'
import type { MockUserRecord, MockPaymentRecord } from '../../seed'

export const VALID_METHODS: ReadonlySet<PaymentMethod> = new Set([
  'CASH',
  'MOBILE_MONEY',
  'BANK_TRANSFER',
  'CHECK',
])

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function getGuardianChildStudentIds(user: MockUserRecord, schoolId: string): Set<string> {
  const guardianIds = new Set(
    mockDb.guardians.filter((g) => g.school === schoolId && g.user === user.id).map((g) => g.id),
  )
  return new Set(
    mockDb.studentGuardians
      .filter((sg) => sg.school === schoolId && guardianIds.has(sg.guardian))
      .map((sg) => sg.student),
  )
}

/** Personne n'encaisse à la caisse pour son propre enfant : la direction s'en charge. */
export function isReservedToDirection(user: MockUserRecord, schoolId: string, student: string) {
  return user.role === 'CASHIER' && getGuardianChildStudentIds(user, schoolId).has(student)
}

export function serializePayment(record: MockPaymentRecord): PaymentTransactionDto {
  const year = mockDb.years.find((y) => y.id === record.academic_year)
  const student = mockDb.students.find((s) => s.id === record.student)
  const classroom = mockDb.classrooms.find((c) => c.id === record.classroom)
  const feeConfig = mockDb.feeConfigs.find(
    (fc) =>
      fc.school === record.school &&
      fc.classroom === record.classroom &&
      fc.academic_year === record.academic_year,
  )
  const installment = feeConfig?.installments.find((i) => i.id === record.installment)

  return {
    id: record.id,
    receipt_number: record.receipt_number,
    entry_type: 'INCOME',
    school: record.school,
    academic_year: record.academic_year,
    academic_year_label: year?.label ?? classroom?.academic_year_label ?? '',
    student: record.student,
    student_matricule: student?.matricule ?? '',
    student_name: student ? `${student.first_name} ${student.last_name}`.trim() : '',
    classroom: record.classroom,
    classroom_name: classroom?.name ?? '',
    installment: record.installment,
    installment_label: installment?.label ?? 'Tranche',
    amount: record.amount,
    payment_method: record.payment_method,
    note: record.note,
    status: record.status,
    paid_at: record.paid_at,
    recorded_by_name: record.recorded_by_name,
    cancelled_at: record.cancelled_at,
    cancelled_by_name: record.cancelled_by_name,
    cancellation_reason: record.cancellation_reason,
  }
}

export function resolveSchoolYearId(
  schoolId: string,
  requestedYearId: string | null,
): string | null {
  const schoolYears = mockDb.years.filter((y) => y.school === schoolId)
  if (requestedYearId) {
    return schoolYears.find((y) => y.id === requestedYearId)?.id ?? null
  }
  return (
    schoolYears.find((y) => y.is_active)?.id ??
    schoolYears.slice().sort((a, b) => b.start_date.localeCompare(a.start_date))[0]?.id ??
    null
  )
}

export function computeStudentTuition(
  schoolId: string,
  studentId: string,
  academicYearId: string,
): StudentTuitionDetailDto | null {
  const school = mockDb.schools.find((s) => s.id === schoolId)
  const student = mockDb.students.find((s) => s.id === studentId && s.school === schoolId)
  const year = mockDb.years.find((y) => y.id === academicYearId && y.school === schoolId)
  if (!school || !student || !year) return null

  const enrollment = mockDb.enrollments.find(
    (e) => e.school === schoolId && e.student === studentId && e.academic_year === year.id,
  )
  const classroom = enrollment
    ? mockDb.classrooms.find((c) => c.id === enrollment.classroom && c.school === schoolId)
    : undefined

  if (!classroom) return null

  const referenceDate = getLocalDateInTimezone(school.timezone)
  const { overdue_grace_days } = getMockSchoolSettings(schoolId)
  const feeConfig = mockDb.feeConfigs.find(
    (fc) => fc.school === schoolId && fc.classroom === classroom.id && fc.academic_year === year.id,
  )

  const studentPayments = mockDb.payments
    .filter((p) => p.school === schoolId && p.student === studentId && p.academic_year === year.id)
    .slice()
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))

  if (!feeConfig) {
    return {
      student: student.id,
      matricule: student.matricule,
      first_name: student.first_name,
      last_name: student.last_name,
      classroom: classroom.id,
      classroom_name: classroom.name,
      academic_year: year.id,
      academic_year_label: year.label,
      is_year_archived: year.is_archived,
      school_name: school.name,
      school_timezone: school.timezone,
      reference_date: referenceDate,
      has_fee_config: false,
      total_due: 0,
      total_paid: 0,
      total_remaining: 0,
      overall_status: 'UNCONFIGURED',
      installments: [],
      payments: studentPayments.map(serializePayment),
    }
  }

  const installments: PaymentInstallmentStatusDto[] = feeConfig.installments
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((inst) => {
      const paidAmount = studentPayments
        .filter((p) => p.status === 'VALID' && p.installment === inst.id)
        .reduce((sum, p) => sum + p.amount, 0)
      const remainingAmount = Math.max(0, inst.amount - paidAmount)
      return {
        id: inst.id,
        order: inst.order,
        label: inst.label,
        due_date: inst.due_date,
        amount: inst.amount,
        paid_amount: paidAmount,
        remaining_amount: remainingAmount,
        status: classifyInstallmentStatus(
          inst.amount,
          paidAmount,
          addDays(inst.due_date, overdue_grace_days),
          referenceDate,
        ),
      }
    })

  const totalDue = feeConfig.total_amount
  const totalPaid = installments.reduce((sum, inst) => sum + inst.paid_amount, 0)
  const totalRemaining = Math.max(0, totalDue - totalPaid)

  return {
    student: student.id,
    matricule: student.matricule,
    first_name: student.first_name,
    last_name: student.last_name,
    classroom: classroom.id,
    classroom_name: classroom.name,
    academic_year: year.id,
    academic_year_label: year.label,
    is_year_archived: year.is_archived,
    school_name: school.name,
    school_timezone: school.timezone,
    reference_date: referenceDate,
    has_fee_config: true,
    total_due: totalDue,
    total_paid: totalPaid,
    total_remaining: totalRemaining,
    overall_status: classifyOverallTuitionStatus(
      true,
      totalPaid,
      totalRemaining,
      installments.map((i) => i.status),
    ),
    installments,
    payments: studentPayments.map(serializePayment),
  }
}
