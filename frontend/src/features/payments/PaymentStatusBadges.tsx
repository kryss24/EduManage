import type {
  InstallmentPaymentStatus,
  PaymentRecordStatus,
  StudentTuitionStatus,
} from '../../api/types/payments'
import { StatusText } from '../../components/ui'
import {
  INSTALLMENT_STATUS_LABELS,
  STUDENT_TUITION_STATUS_LABELS,
} from '../../utils/paymentStatus'

const TUITION_VARIANT: Record<
  StudentTuitionStatus,
  'success' | 'info' | 'danger' | 'warning' | 'neutral'
> = {
  PAID: 'success',
  PARTIAL: 'info',
  OVERDUE: 'danger',
  PENDING: 'warning',
  UNCONFIGURED: 'neutral',
}

export function StudentTuitionStatusBadge({ status }: { status: StudentTuitionStatus }) {
  return <StatusText tone={TUITION_VARIANT[status]}>{STUDENT_TUITION_STATUS_LABELS[status]}</StatusText>
}

export function InstallmentStatusBadge({ status }: { status: InstallmentPaymentStatus }) {
  return <StatusText tone={TUITION_VARIANT[status]}>{INSTALLMENT_STATUS_LABELS[status]}</StatusText>
}

export function PaymentRecordStatusBadge({ status }: { status: PaymentRecordStatus }) {
  return (
    <StatusText tone={status === 'VALID' ? 'success' : 'danger'}>
      {status === 'VALID' ? 'Valide' : 'Annulé'}
    </StatusText>
  )
}
