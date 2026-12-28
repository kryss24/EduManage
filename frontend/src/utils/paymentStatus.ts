import type {
  InstallmentPaymentStatus,
  PaymentMethod,
  StudentTuitionStatus,
} from '../api/types/payments'

/** Longueur minimale du motif d'une annulation. */
export const MIN_CANCEL_REASON = 5

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Espèces',
  MOBILE_MONEY: 'Mobile Money',
  BANK_TRANSFER: 'Virement bancaire',
  CHECK: 'Chèque',
}

export const INSTALLMENT_STATUS_LABELS: Record<InstallmentPaymentStatus, string> = {
  PAID: 'Payé',
  PARTIAL: 'Partiel',
  OVERDUE: 'En retard',
  PENDING: 'À échoir',
}

export const STUDENT_TUITION_STATUS_LABELS: Record<StudentTuitionStatus, string> = {
  PAID: 'Payé',
  PARTIAL: 'Partiel',
  OVERDUE: 'En retard',
  PENDING: 'À échoir',
  UNCONFIGURED: 'Non configurée',
}

/**
 * Calcule la date du jour au format AAAA-MM-JJ dans le fuseau horaire de l'école
 * (ex. Africa/Douala) afin d'éviter tout décalage autour de minuit UTC vs local.
 */
export function getLocalDateInTimezone(timezone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now)
    const year = parts.find((p) => p.type === 'year')?.value
    const month = parts.find((p) => p.type === 'month')?.value
    const day = parts.find((p) => p.type === 'day')?.value
    if (year && month && day) {
      return `${year}-${month}-${day}`
    }
  } catch {
    // Repli UTC uniquement si le fuseau fourni est invalide.
  }
  return now.toISOString().slice(0, 10)
}

/**
 * Calcule le statut d'une tranche selon la date de référence dans le fuseau de l'école.
 */
export function classifyInstallmentStatus(
  amountDue: number,
  paidAmount: number,
  dueDate: string,
  referenceDate: string,
): InstallmentPaymentStatus {
  const remaining = Math.max(0, amountDue - paidAmount)
  if (remaining === 0) {
    return 'PAID'
  }
  if (dueDate < referenceDate) {
    return 'OVERDUE'
  }
  if (paidAmount > 0) {
    return 'PARTIAL'
  }
  return 'PENDING'
}

export function classifyOverallTuitionStatus(
  hasConfig: boolean,
  totalPaid: number,
  totalRemaining: number,
  installmentStatuses: ReadonlyArray<InstallmentPaymentStatus>,
): StudentTuitionStatus {
  if (!hasConfig) {
    return 'UNCONFIGURED'
  }
  if (totalRemaining === 0) {
    return 'PAID'
  }
  if (installmentStatuses.includes('OVERDUE')) {
    return 'OVERDUE'
  }
  if (totalPaid > 0) {
    return 'PARTIAL'
  }
  return 'PENDING'
}
