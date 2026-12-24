import { useMemo, useRef, useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type {
  PaymentInstallmentStatusDto,
  PaymentMethod,
  PaymentTransactionDto,
} from '../../api/types/payments'
import { Alert, Button, Input, Modal } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import { usePaymentMutations } from './hooks'

function generatePaymentIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pay-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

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
  const { recordPayment } = usePaymentMutations()

  const payableInstallments = useMemo(
    () => installments.filter((i) => i.remaining_amount > 0),
    [installments],
  )

  const [selectedInstallmentId, setSelectedInstallmentId] = useState('')
  const [amountRaw, setAmountRaw] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null)
  const { data: settings } = useSchoolSettingsQuery()
  const acceptedMethods =
    settings?.accepted_payment_methods ?? (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[])
  const effectiveMethod = paymentMethod ?? acceptedMethods[0]!
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [createdPayment, setCreatedPayment] = useState<PaymentTransactionDto | null>(null)

  const submitLockRef = useRef(false)
  const idempotencyKeyRef = useRef<string | null>(null)

  const effectiveInstallmentId =
    (selectedInstallmentId &&
      payableInstallments.some((i) => i.id === selectedInstallmentId) &&
      selectedInstallmentId) ||
    (initialInstallmentId &&
      payableInstallments.some((i) => i.id === initialInstallmentId) &&
      initialInstallmentId) ||
    payableInstallments[0]?.id ||
    ''

  const activeInstallment = payableInstallments.find((i) => i.id === effectiveInstallmentId)
  const maxRemaining = activeInstallment?.remaining_amount ?? 0

  const parsedAmount = /^\d+$/.test(amountRaw.trim()) ? Number(amountRaw.trim()) : NaN
  const isAmountValid =
    Number.isInteger(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxRemaining

  const resetAndClose = () => {
    setSelectedInstallmentId('')
    setAmountRaw('')
    setPaymentMethod(null)
    setNote('')
    setFormError(null)
    setFieldErrors({})
    setCreatedPayment(null)
    idempotencyKeyRef.current = null
    submitLockRef.current = false
    onClose()
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitLockRef.current || recordPayment.isPending) return
    setFormError(null)
    setFieldErrors({})

    if (!activeInstallment) {
      setFormError('Aucune tranche à payer disponible.')
      return
    }
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setFieldErrors({ amount: 'Saisissez un montant entier strictement positif en FCFA.' })
      return
    }
    if (parsedAmount > maxRemaining) {
      setFieldErrors({
        amount: `Le montant dépasse le reste à payer sur cette tranche (${formatMoney(maxRemaining)}).`,
      })
      return
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generatePaymentIdempotencyKey()
    }

    submitLockRef.current = true
    try {
      const payment = await recordPayment.mutateAsync({
        payload: {
          student: studentId,
          installment: activeInstallment.id,
          amount: parsedAmount,
          payment_method: effectiveMethod,
          note: note.trim() || undefined,
        },
        idempotencyKey: idempotencyKeyRef.current,
      })
      setCreatedPayment(payment)
      idempotencyKeyRef.current = null
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    } finally {
      submitLockRef.current = false
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={resetAndClose}
      title={`Enregistrer un paiement — ${studentName}`}
    >
      {createdPayment ? (
        <div className="space-y-4">
          <Alert variant="success" title="Paiement enregistré">
            <p>
              Reçu généré :{' '}
              <strong className="font-mono">{createdPayment.receipt_number}</strong>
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
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <Alert variant="danger">{formError}</Alert>}

          <div>
            <label
              htmlFor="payment-installment"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Tranche
            </label>
            <select
              id="payment-installment"
              value={effectiveInstallmentId}
              onChange={(e) => {
                setSelectedInstallmentId(e.target.value)
                idempotencyKeyRef.current = null
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {payableInstallments.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.label} — Reste : {formatMoney(inst.remaining_amount)}
                </option>
              ))}
            </select>
            {activeInstallment && (
              <p className="text-xs text-[var(--color-text-muted)] mt-1">
                Reste à payer sur cette tranche :{' '}
                <strong>{formatMoney(activeInstallment.remaining_amount)}</strong>
              </p>
            )}
          </div>

          <Input
            label="Montant à encaisser (FCFA)"
            type="text"
            inputMode="numeric"
            placeholder={maxRemaining > 0 ? String(maxRemaining) : '0'}
            value={amountRaw}
            onChange={(e) => {
              setAmountRaw(e.target.value)
              idempotencyKeyRef.current = null
              setFieldErrors((prev) => ({ ...prev, amount: '' }))
            }}
            error={
              fieldErrors.amount ||
              (amountRaw.trim().length > 0 && Number.isInteger(parsedAmount) && parsedAmount > maxRemaining
                ? `Montant maximal autorisé : ${formatMoney(maxRemaining)}`
                : undefined)
            }
            helperText="Entier en FCFA (paiement partiel ou solde de la tranche)"
          />

          <div className="flex flex-wrap gap-2">
            {maxRemaining > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAmountRaw(String(maxRemaining))
                  idempotencyKeyRef.current = null
                  setFieldErrors({})
                }}
              >
                Solder la tranche ({formatMoney(maxRemaining)})
              </Button>
            )}
          </div>

          <div>
            <label
              htmlFor="payment-method"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Mode de paiement
            </label>
            <select
              id="payment-method"
              value={effectiveMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value as PaymentMethod)
                idempotencyKeyRef.current = null
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {acceptedMethods.map((method) => (
                <option key={method} value={method}>
                  {PAYMENT_METHOD_LABELS[method]}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Note (facultative)"
            placeholder="Ex. Bordereau ou référence..."
            value={note}
            onChange={(e) => {
              setNote(e.target.value)
              idempotencyKeyRef.current = null
            }}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={resetAndClose}>
              Annuler
            </Button>
            <Button
              type="submit"
              isLoading={recordPayment.isPending}
              disabled={!activeInstallment || !isAmountValid || recordPayment.isPending}
            >
              Confirmer l’encaissement
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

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
    if (reason.trim().length < 3) {
      setError('Veuillez saisir un motif d’annulation (au moins 3 caractères).')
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
              Motif d’annulation (obligatoire)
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
              disabled={reason.trim().length < 3}
            >
              Confirmer l’annulation
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
