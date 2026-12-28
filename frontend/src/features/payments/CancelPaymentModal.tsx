import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { PaymentTransactionDto } from '../../api/types/payments'
import { Modal, Alert, Button } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { MIN_CANCEL_REASON } from '../../utils/paymentStatus'
import { usePaymentMutations } from './hooks'

export function CancelPaymentModal({
  payment,
  onClose,
}: {
  payment: PaymentTransactionDto | null
  onClose: () => void
}) {
  const { cancelPayment } = usePaymentMutations()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleClose = () => {
    setReason('')
    setError(null)
    onClose()
  }

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault()
    if (!payment) return
    setError(null)
    if (reason.trim().length < MIN_CANCEL_REASON) {
      setError(`Veuillez saisir un motif d’annulation (au moins ${MIN_CANCEL_REASON} caractères).`)
      return
    }
    try {
      await cancelPayment.mutateAsync({
        paymentId: payment.id,
        payload: { reason: reason.trim() },
      })
      handleClose()
    } catch (err) {
      setError(getHumanErrorMessage(err))
    }
  }

  return (
    <Modal
      isOpen={Boolean(payment)}
      onClose={handleClose}
      title={payment ? `Annuler le reçu ${payment.receipt_number}` : 'Annuler un paiement'}
    >
      {payment && (
        <form onSubmit={handleConfirm} className="space-y-4">
          <Alert variant="warning">
            Le paiement de <strong>{formatMoney(payment.amount)}</strong> pour{' '}
            <strong>{payment.student_name}</strong> ne sera jamais supprimé : il restera visible
            avec le statut « Annulé » dans les journaux comptables.
          </Alert>
          {error && <Alert variant="danger">{error}</Alert>}

          <div>
            <label
              htmlFor="cancel-payment-reason"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Motif d’annulation ({MIN_CANCEL_REASON} caractères au moins)
            </label>
            <textarea
              id="cancel-payment-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex. Erreur de saisie du montant..."
              required
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={handleClose}>
              Fermer
            </Button>
            <Button
              type="submit"
              variant="danger"
              isLoading={cancelPayment.isPending}
              disabled={reason.trim().length < MIN_CANCEL_REASON}
            >
              Confirmer l’annulation
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
