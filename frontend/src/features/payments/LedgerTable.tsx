import type { Dispatch, SetStateAction } from 'react'
import type { PaymentTransactionDto } from '../../api/types/payments'
import { formatMoney, formatDateTimeFr } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { PaymentRecordStatusBadge } from './PaymentStatusBadges'

interface LedgerTableProps {
  transactions: PaymentTransactionDto[]
  setReceiptPaymentId: Dispatch<SetStateAction<string | null>>
  onSelectStudent: (studentId: string) => void
  canAdminPayments: boolean
  setCancelTarget: Dispatch<SetStateAction<PaymentTransactionDto | null>>
}

export function LedgerTable({
  transactions,
  setReceiptPaymentId,
  onSelectStudent,
  canAdminPayments,
  setCancelTarget,
}: LedgerTableProps) {
  return (
    <div
      className="overflow-x-auto border-t border-[var(--color-ruling)]"
      tabIndex={0}
      role="region"
      aria-label="Historique des transactions"
    >
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th
              scope="col"
              className="w-24 px-3 py-3 font-semibold border-r-2 border-[var(--color-accent)]/55"
            >
              Date
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Référence
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Tiers
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Libellé
            </th>
            <th scope="col" className="px-3 py-3 font-semibold text-right">
              Entrée
            </th>
            <th scope="col" className="px-3 py-3 font-semibold text-right">
              Sortie
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Statut
            </th>
            <th scope="col" className="px-3 py-3 font-semibold text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {transactions.map((tx) => {
            const isExpense = tx.entry_type === 'EXPENSE'
            const amount = (
              <span
                className={
                  tx.status === 'CANCELLED'
                    ? 'line-through text-[var(--color-danger)]'
                    : 'text-[var(--color-text)]'
                }
              >
                {formatMoney(tx.amount)}
              </span>
            )
            const empty = <span className="text-[var(--color-text-muted)]">—</span>
            return (
              <tr key={tx.id} className="hover:bg-[var(--color-bg)]">
                <td className="w-24 px-3 py-2.5 text-xs tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                  {formatDateTimeFr(tx.paid_at)}
                </td>
                <th
                  scope="row"
                  className="px-3 py-2.5 text-xs font-medium tabular-nums whitespace-nowrap text-[var(--color-text)]"
                >
                  {tx.receipt_number}
                </th>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-[var(--color-text)]">{tx.student_name}</div>
                  <div className="text-xs whitespace-nowrap text-[var(--color-text-muted)]">
                    {tx.student_matricule}
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <div className="text-[var(--color-text)]">{tx.installment_label}</div>
                  <div className="text-xs text-[var(--color-text-muted)]">
                    {tx.classroom_name} · {PAYMENT_METHOD_LABELS[tx.payment_method]}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                  {isExpense ? empty : amount}
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                  {isExpense ? amount : empty}
                </td>
                <td className="px-3 py-2.5">
                  <PaymentRecordStatusBadge status={tx.status} />
                  {tx.cancellation_reason && (
                    <p className="mt-1 text-xs text-[var(--color-danger)]">
                      {tx.cancellation_reason}
                    </p>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  {!isExpense && (
                    <div className="flex items-center justify-end gap-3">
                      <button
                        type="button"
                        className="text-action text-[var(--color-primary)]"
                        onClick={() => setReceiptPaymentId(tx.id)}
                      >
                        Reçu
                      </button>
                      <button
                        type="button"
                        className="text-action text-[var(--color-action)]"
                        onClick={() => onSelectStudent(tx.student)}
                      >
                        Fiche
                      </button>
                      {canAdminPayments && tx.status === 'VALID' && (
                        <button
                          type="button"
                          className="text-action text-[var(--color-danger)]"
                          onClick={() => setCancelTarget(tx)}
                        >
                          Annuler
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
