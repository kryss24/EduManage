import { Alert, Button } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import type { PaymentTransactionDto } from '../../api/types/payments'

interface PaymentRecordedProps {
  createdPayment: PaymentTransactionDto
  resetAndClose: () => void
  onOpenReceipt: (paymentId: string) => void
}

export function PaymentRecorded({
  createdPayment,
  resetAndClose,
  onOpenReceipt,
}: PaymentRecordedProps) {
  return (
    <div className="space-y-4">
      <Alert variant="success" title="Paiement enregistré">
        <p>
          Reçu généré : <strong className="font-mono">{createdPayment.receipt_number}</strong>
        </p>
        <p className="mt-1">
          Montant encaissé : <strong>{formatMoney(createdPayment.amount)}</strong> (
          {createdPayment.installment_label})
        </p>
      </Alert>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={resetAndClose}>
          Fermer
        </Button>
        <Button
          type="button"
          onClick={() => {
            const pid = createdPayment.id
            resetAndClose()
            onOpenReceipt(pid)
          }}
        >
          Voir / Imprimer le reçu
        </Button>
      </div>
    </div>
  )
}
