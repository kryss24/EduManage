import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { TeacherSalarySummaryDto } from '../../api/types/salaries'
import { Alert, EmptyState, Modal, PaginationBar } from '../../components/ui'
import { formatDateTimeFr, formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { useSalaryPaymentsQuery } from './hooks'

const PAGE_SIZE = 12

/** Tous les salaires versés à un enseignant, sans filtre de mois. */
export function TeacherSalaryHistoryModal({
  teacher,
  onClose,
}: {
  teacher: TeacherSalarySummaryDto
  onClose: () => void
}) {
  const [page, setPage] = useState(1)
  const query = useSalaryPaymentsQuery({ teacher: teacher.teacher, page, page_size: PAGE_SIZE })
  const rows = query.data?.results ?? []

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={`Historique des salaires — ${teacher.first_name} ${teacher.last_name}`}
    >
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement de l’historique...
        </p>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aucun salaire versé"
          description="Les salaires payés à cet enseignant apparaîtront ici."
        />
      ) : (
        <>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Salaires versés">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-ruling)] text-[var(--color-text-muted)]">
                <tr>
                  <th scope="col" className="py-2 pr-3">Mois</th>
                  <th scope="col" className="py-2 pr-3 text-right">Montant</th>
                  <th scope="col" className="py-2 pr-3">Versé le</th>
                  <th scope="col" className="py-2 pr-3">Mode</th>
                  <th scope="col" className="py-2 pr-3">Référence</th>
                  <th scope="col" className="py-2">Auteur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-ruling)]">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="py-2.5 pr-3 font-semibold whitespace-nowrap">
                      {row.month}
                    </th>
                    <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap">
                      {formatMoney(row.amount)}
                      {row.status === 'CANCELLED' && (
                        <span className="block text-xs text-[var(--color-danger)]">Annulé</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                      {formatDateTimeFr(row.paid_at)}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                      {PAYMENT_METHOD_LABELS[row.payment_method]}
                    </td>
                    <td className="py-2.5 pr-3 text-xs whitespace-nowrap text-[var(--color-text-muted)]">
                      {row.reference}
                    </td>
                    <td className="py-2.5 text-xs text-[var(--color-text-muted)]">
                      {row.recorded_by_name}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            totalCount={query.data?.count ?? 0}
            pageSize={PAGE_SIZE}
            hasNext={Boolean(query.data?.next)}
            hasPrevious={Boolean(query.data?.previous)}
            onPageChange={setPage}
          />
        </>
      )}
    </Modal>
  )
}
