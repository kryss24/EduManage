import type { PaymentInstallmentStatusDto } from '../../api/types/payments'
import { Modal } from '../../components/ui'
import { useRecordPayment } from './useRecordPayment'
import { PaymentRecorded } from './PaymentRecorded'
import { RecordPaymentForm } from './RecordPaymentForm'

export function RecordPaymentModal({
  isOpen,
  studentId,
  studentName,
  installments,
  initialInstallmentId,
  onClose,
  onOpenReceipt,
}: {
  isOpen: boolean
  studentId: string
  studentName: string
  installments: PaymentInstallmentStatusDto[]
  initialInstallmentId?: string
  onClose: () => void
  onOpenReceipt: (paymentId: string) => void
}) {
  const payment = useRecordPayment({ installments, initialInstallmentId, onClose, studentId })

  return (
    <Modal
      isOpen={isOpen}
      onClose={payment.resetAndClose}
      title={`Enregistrer un paiement — ${studentName}`}
    >
      {payment.createdPayment ? (
        <PaymentRecorded
          createdPayment={payment.createdPayment}
          resetAndClose={payment.resetAndClose}
          onOpenReceipt={onOpenReceipt}
        />
      ) : (
        <RecordPaymentForm payment={payment} />
      )}
    </Modal>
  )
}
