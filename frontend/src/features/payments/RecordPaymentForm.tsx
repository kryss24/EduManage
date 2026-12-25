import type { PaymentMethod } from '../../api/types/payments'
import { Alert, Input, Button } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import type { RecordPayment } from './useRecordPayment'

interface RecordPaymentFormProps {
  payment: RecordPayment
}

export function RecordPaymentForm({ payment }: RecordPaymentFormProps) {
  return (
    <form onSubmit={payment.handleSubmit} className="space-y-4">
      {payment.formError && <Alert variant="danger">{payment.formError}</Alert>}

      <div>
        <label
          htmlFor="payment-installment"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Tranche
        </label>
        <select
          id="payment-installment"
          value={payment.effectiveInstallmentId}
          onChange={(e) => {
            payment.setSelectedInstallmentId(e.target.value)
            payment.forgetKey()
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          {payment.payableInstallments.map((inst) => (
            <option key={inst.id} value={inst.id}>
              {inst.label} — Reste : {formatMoney(inst.remaining_amount)}
            </option>
          ))}
        </select>
        {payment.activeInstallment && (
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Reste à payer sur cette tranche :{' '}
            <strong>{formatMoney(payment.activeInstallment.remaining_amount)}</strong>
          </p>
        )}
      </div>

      <Input
        label="Montant à encaisser (FCFA)"
        type="text"
        inputMode="numeric"
        placeholder={payment.maxRemaining > 0 ? String(payment.maxRemaining) : '0'}
        value={payment.amountRaw}
        onChange={(e) => {
          payment.setAmountRaw(e.target.value)
          payment.forgetKey()
          payment.setFieldErrors((prev) => ({ ...prev, amount: '' }))
        }}
        error={
          payment.fieldErrors.amount ||
          (payment.amountRaw.trim().length > 0 &&
          Number.isInteger(payment.parsedAmount) &&
          payment.parsedAmount > payment.maxRemaining
            ? `Montant maximal autorisé : ${formatMoney(payment.maxRemaining)}`
            : undefined)
        }
        helperText="Entier en FCFA (paiement partiel ou solde de la tranche)"
      />

      <div className="flex flex-wrap gap-2">
        {payment.maxRemaining > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              payment.setAmountRaw(String(payment.maxRemaining))
              payment.forgetKey()
              payment.setFieldErrors({})
            }}
          >
            Solder la tranche ({formatMoney(payment.maxRemaining)})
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
          value={payment.effectiveMethod}
          onChange={(e) => {
            payment.setPaymentMethod(e.target.value as PaymentMethod)
            payment.forgetKey()
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          {payment.acceptedMethods.map((method) => (
            <option key={method} value={method}>
              {PAYMENT_METHOD_LABELS[method]}
            </option>
          ))}
        </select>
      </div>

      <Input
        label="Note (facultative)"
        placeholder="Ex. Bordereau ou référence..."
        value={payment.note}
        onChange={(e) => {
          payment.setNote(e.target.value)
          payment.forgetKey()
        }}
      />

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={payment.resetAndClose}>
          Annuler
        </Button>
        <Button
          type="submit"
          isLoading={payment.recordPayment.isPending}
          disabled={
            !payment.activeInstallment || !payment.isAmountValid || payment.recordPayment.isPending
          }
        >
          Confirmer l’encaissement
        </Button>
      </div>
    </form>
  )
}
