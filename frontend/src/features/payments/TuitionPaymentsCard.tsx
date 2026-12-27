import type { Dispatch, SetStateAction } from 'react'
import type { StudentTuitionDetailDto, PaymentTransactionDto } from '../../api/types/payments'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui'
import { formatDateTimeFr, formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { PaymentRecordStatusBadge } from './PaymentStatusBadges'

interface TuitionPaymentsCardProps {
  detail: StudentTuitionDetailDto
  setReceiptPaymentId: Dispatch<SetStateAction<string | null>>
  canAdminPayments: boolean
  setCancelTarget: Dispatch<SetStateAction<PaymentTransactionDto | null>>
}

export function TuitionPaymentsCard({
  detail,
  setReceiptPaymentId,
  canAdminPayments,
  setCancelTarget,
}: TuitionPaymentsCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Paiements enregistrés ({detail.payments.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {detail.payments.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Aucun versement enregistré pour cet élève sur cette année scolaire.
          </p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
            <table className="w-full text-sm text-left">
              <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                <tr>
                  <th scope="col" className="py-2 pr-3">
                    Reçu
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Date
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Tranche
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {detail.reserved_to_direction ? 'Encaissé par' : 'Mode'}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right">
                    Montant
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    État
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-ruling)]">
                {detail.payments.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="py-2 pr-3 font-mono text-xs font-semibold">
                      {p.receipt_number}
                    </th>
                    <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                      {formatDateTimeFr(p.paid_at)}
                    </td>
                    <td className="py-2 pr-3">{p.installment_label}</td>
                    <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                      {detail.reserved_to_direction
                        ? p.recorded_by_name
                        : PAYMENT_METHOD_LABELS[p.payment_method]}
                    </td>
                    <td
                      className={`py-2 pr-3 text-right font-semibold ${
                        p.status === 'CANCELLED' ? 'line-through text-[var(--color-danger)]' : ''
                      }`}
                    >
                      {formatMoney(p.amount)}
                    </td>
                    <td className="py-2 pr-3">
                      <PaymentRecordStatusBadge status={p.status} />
                      {p.cancellation_reason && (
                        <p className="text-xs text-[var(--color-danger)] mt-1">
                          Motif : {p.cancellation_reason}
                        </p>
                      )}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          className="text-action text-[var(--color-primary)]"
                          onClick={() => setReceiptPaymentId(p.id)}
                        >
                          Voir reçu
                        </button>
                        {canAdminPayments && !detail.is_year_archived && p.status === 'VALID' && (
                          <button
                            type="button"
                            className="text-action text-[var(--color-danger)]"
                            onClick={() => setCancelTarget(p)}
                          >
                            Annuler
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
