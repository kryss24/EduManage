import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { PaginatedResponse } from '../../api/pagination'
import type { SalaryPaymentDto } from '../../api/types/salaries'
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Alert,
  EmptyState,
  PaginationBar,
} from '../../components/ui'
import { formatDateTimeFr, formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { PaymentRecordStatusBadge } from '../payments/PaymentStatusBadges'

interface SalariesHistoryCardProps {
  historyQuery: UseQueryResult<PaginatedResponse<SalaryPaymentDto>, Error>
  historyRows: SalaryPaymentDto[]
  historyPage: number
  setHistoryPage: Dispatch<SetStateAction<number>>
  /** Absent quand la personne ne peut pas annuler. */
  onCancel?: (payment: SalaryPaymentDto) => void
}

export function SalariesHistoryCard({
  historyQuery,
  historyRows,
  historyPage,
  setHistoryPage,
  onCancel,
}: SalariesHistoryCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des versements ({historyQuery.data?.count ?? 0})</CardTitle>
      </CardHeader>
      <CardContent>
        {historyQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(historyQuery.error)}</Alert>
        ) : historyQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement de l’historique...
          </p>
        ) : historyRows.length === 0 ? (
          <EmptyState
            title="Aucun versement pour ce mois"
            description="Les salaires payés apparaîtront ici ainsi que dans les sorties du Centre financier."
          />
        ) : (
          <>
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="group"
              aria-label="Tableau défilant"
            >
              <table className="w-full text-sm text-left">
                <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                  <tr>
                    <th scope="col" className="py-2 pr-3">
                      Référence
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Enseignant
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Mois
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Date
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Mode
                    </th>
                    <th scope="col" className="py-2 pr-3 text-right">
                      Montant
                    </th>
                    <th scope="col" className="py-2 pr-3">
                      Auteur
                    </th>
                    <th scope="col" className="py-2">
                      Statut
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-ruling)]">
                  {historyRows.map((row) => (
                    <tr key={row.id}>
                      <th scope="row" className="py-2 pr-3 font-mono text-xs font-semibold">
                        {row.reference}
                      </th>
                      <td className="py-2 pr-3 font-medium">{row.teacher_name}</td>
                      <td className="py-2 pr-3 text-xs">{row.month}</td>
                      <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                        {formatDateTimeFr(row.paid_at)}
                      </td>
                      <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                        {PAYMENT_METHOD_LABELS[row.payment_method]}
                      </td>
                      <td
                        className={`py-2 pr-3 text-right font-semibold ${
                          row.status === 'CANCELLED'
                            ? 'line-through text-[var(--color-danger)]'
                            : ''
                        }`}
                      >
                        {formatMoney(row.amount)}
                      </td>
                      <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                        {row.recorded_by_name}
                      </td>
                      <td className="py-2">
                        <PaymentRecordStatusBadge status={row.status} />
                        {row.cancellation_reason && (
                          <p className="mt-1 text-xs text-[var(--color-danger)]">
                            {row.cancellation_reason}
                          </p>
                        )}
                        {onCancel && row.status === 'VALID' && (
                          <button
                            type="button"
                            aria-label={`Annuler le versement ${row.reference}`}
                            className="text-action ml-3 text-[var(--color-danger)]"
                            onClick={() => onCancel(row)}
                          >
                            Annuler
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={historyPage}
              totalCount={historyQuery.data?.count ?? 0}
              pageSize={10}
              hasNext={Boolean(historyQuery.data?.next)}
              hasPrevious={Boolean(historyQuery.data?.previous)}
              onPageChange={setHistoryPage}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}
