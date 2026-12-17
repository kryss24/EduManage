import type {
  InstallmentPaymentStatus,
  PaymentRecordStatus,
  StudentTuitionStatus,
} from '../../api/types/payments'
import { Badge } from '../../components/ui'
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
  return <Badge variant={TUITION_VARIANT[status]}>{STUDENT_TUITION_STATUS_LABELS[status]}</Badge>
}

export function InstallmentStatusBadge({ status }: { status: InstallmentPaymentStatus }) {
  return <Badge variant={TUITION_VARIANT[status]}>{INSTALLMENT_STATUS_LABELS[status]}</Badge>
}

export function PaymentRecordStatusBadge({ status }: { status: PaymentRecordStatus }) {
  return (
    <Badge variant={status === 'VALID' ? 'success' : 'danger'}>
      {status === 'VALID' ? 'Valide' : 'Annulé'}
    </Badge>
  )
}
