import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SalaryPaymentDto } from '../../api/types/salaries'
import { Alert, Button, Modal } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { MIN_CANCEL_REASON } from '../../utils/paymentStatus'
import { useCancelSalaryMutation } from './hooks'

/** Réservé à la direction : le versement annulé reste visible, et le mois redevient payable. */
export function CancelSalaryModal({
  payment,
  onClose,
  onDone,
}: {
  payment: SalaryPaymentDto
  onClose: () => void
  onDone: (message: string) => void
}) {
  const cancelSalary = useCancelSalaryMutation()
  const [reason, setReason] = useState('')
  const isReady = reason.trim().length >= MIN_CANCEL_REASON

  const handleConfirm = async (event: FormEvent) => {
    event.preventDefault()
    if (!isReady) return
    try {
      const cancelled = await cancelSalary.mutateAsync({ id: payment.id, reason: reason.trim() })
      onDone(`Le versement ${cancelled.reference} est annulé.`)
    } catch {
      // L'erreur est affichée dans la fenêtre
    }
  }

  return (
    <Modal isOpen onClose={onClose} title={`Annuler le versement ${payment.reference}`}>
      <form onSubmit={handleConfirm} className="space-y-4">
        <Alert variant="warning">
          Le versement de <strong>{formatMoney(payment.amount)}</strong> à{' '}
          <strong>{payment.teacher_name}</strong> restera visible avec le statut « Annulé ». Le
          salaire de ce mois pourra ensuite être enregistré à nouveau.
        </Alert>
        {cancelSalary.isError && (
          <Alert variant="danger">{getHumanErrorMessage(cancelSalary.error)}</Alert>
        )}
        <div>
          <label
            htmlFor="cancel-salary-reason"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Motif d’annulation ({MIN_CANCEL_REASON} caractères au moins)
          </label>
          <textarea
            id="cancel-salary-reason"
            aria-describedby="cancel-salary-hint"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex. Erreur de mois"
            required
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          />
          <p id="cancel-salary-hint" className="mt-1 text-xs text-[var(--color-text-muted)]">
            L’enseignant lira ce motif dans « Mes salaires ».
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Fermer
          </Button>
          <Button
            type="submit"
            variant="danger"
            isLoading={cancelSalary.isPending}
            disabled={!isReady}
          >
            Confirmer l’annulation
          </Button>
        </div>
      </form>
    </Modal>
  )
}
