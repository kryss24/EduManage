import type { UseMutationResult } from '@tanstack/react-query'
import type { PaymentMethod } from '../../api/types/payments'
import type { SalaryPaymentDto, PaySalaryInput } from '../../api/types/salaries'
import { Modal, Alert, Input, Button } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import type { SalaryPayment } from './useSalaryPayment'

interface PaySalaryModalProps {
  payment: SalaryPayment
  payMutation: UseMutationResult<
    SalaryPaymentDto,
    Error,
    { payload: PaySalaryInput; idempotencyKey: string },
    unknown
  >
}

export function PaySalaryModal({ payment, payMutation }: PaySalaryModalProps) {
  return (
    <Modal
      isOpen={Boolean(payment.payTarget)}
      onClose={payment.closePayModal}
      title={
        payment.payTarget
          ? `Payer le salaire — ${payment.payTarget.first_name} ${payment.payTarget.last_name}`
          : 'Payer le salaire'
      }
    >
      {payment.payTarget && (
        <form onSubmit={payment.handlePaySubmit} className="space-y-4">
          {payment.payError && <Alert variant="danger">{payment.payError}</Alert>}

          <Input
            label="Mois concerné"
            type="month"
            value={payment.payMonth}
            onChange={(e) => {
              payment.setPayMonth(e.target.value)
              payment.forgetKey()
            }}
            error={payment.payFieldErrors.month}
            required
          />

          <Input
            label="Montant du versement (FCFA)"
            type="text"
            inputMode="numeric"
            value={payment.payAmountRaw}
            onChange={(e) => {
              payment.setPayAmountRaw(e.target.value)
              payment.forgetKey()
            }}
            error={payment.payFieldErrors.amount}
            helperText={
              payment.payTarget.monthly_salary !== null
                ? `Salaire de base : ${formatMoney(payment.payTarget.monthly_salary)}`
                : 'Entier positif en FCFA'
            }
          />

          <div>
            <label
              htmlFor="salary-pay-method"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Mode de règlement
            </label>
            <select
              id="salary-pay-method"
              value={payment.payMethod}
              onChange={(e) => payment.setPayMethod(e.target.value as PaymentMethod)}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
                <option key={method} value={method}>
                  {PAYMENT_METHOD_LABELS[method]}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Note (facultative)"
            value={payment.payNote}
            onChange={(e) => payment.setPayNote(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={payment.closePayModal}>
              Annuler
            </Button>
            <Button
              type="submit"
              isLoading={payMutation.isPending}
              disabled={!payment.isAmountValid || payMutation.isPending}
            >
              Confirmer le paiement
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
