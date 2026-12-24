import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  PaymentEntryType,
  PaymentRecordStatus,
  PaymentTransactionDto,
} from '../../api/types/payments'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  ActionIcon,
  Alert,
  EmptyState,
  Input,
  PaginationBar,
  SummaryStrip,
} from '../../components/ui'
import { formatDateFr, formatDateTimeFr, formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { usePaymentsQuery, usePaymentSummaryQuery } from './hooks'
import { CancelPaymentModal } from './PaymentActionModals'
import { PaymentRecordStatusBadge } from './PaymentStatusBadges'
import { ReceiptModal } from './ReceiptModal'

export function FinancialCenterPanel({
  onSelectStudent,
}: {
  onSelectStudent: (studentId: string) => void
}) {
  const { permissions } = useAuth()
  const canAdminPayments = hasFeatureAccess(permissions, 'tuition_payments', 'A')

  const [yearId, setYearId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | PaymentRecordStatus>('')
  const [entryTypeFilter, setEntryTypeFilter] = useState<'' | PaymentEntryType>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<PaymentTransactionDto | null>(null)

  const summaryQuery = usePaymentSummaryQuery({
    academic_year: yearId || undefined,
    classroom: classroomId || undefined,
  })
  const summary = summaryQuery.data
  const effectiveYearId = yearId || summary?.academic_year || ''

  const paymentsQuery = usePaymentsQuery(
    {
      page,
      page_size: 15,
      academic_year: effectiveYearId || undefined,
      classroom: classroomId || undefined,
      status: statusFilter || undefined,
      entry_type: entryTypeFilter || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      search: search.trim() || undefined,
      ordering: '-paid_at',
    },
    Boolean(effectiveYearId),
  )

  const transactions = paymentsQuery.data?.results ?? []
  const totalCount = paymentsQuery.data?.count ?? 0

  return (
    <div className="divide-y divide-[var(--color-ruling)]">
      {summaryQuery.isError && (
        <div className="p-4">
          <Alert variant="danger">{getHumanErrorMessage(summaryQuery.error)}</Alert>
        </div>
      )}

      <SummaryStrip
        items={[
          {
            label: 'Encaissements du jour',
            value: summary ? formatMoney(summary.today_collected) : '—',
            note: formatDateFr(summary?.reference_date),
          },
          {
            label: 'Encaissements du mois',
            value: summary ? formatMoney(summary.month_collected) : '—',
            note: summary
              ? `${summary.active_payments_count} paiement${
                  summary.active_payments_count > 1 ? 's' : ''
                } valide${summary.active_payments_count > 1 ? 's' : ''} · ${
                  summary.cancelled_payments_count
                } annulé${summary.cancelled_payments_count > 1 ? 's' : ''}`
              : '—',
          },
          {
            label: 'Sorties salaires du mois',
            value: summary ? formatMoney(summary.month_expenses ?? 0) : '—',
            note: 'Rémunérations versées aux enseignants',
          },
          {
            label: 'Taux de recouvrement',
            value: summary ? `${summary.collection_rate.toLocaleString('fr-FR')} %` : '—',
            progress: summary?.collection_rate ?? 0,
            note: summary
              ? `${formatMoney(summary.total_collected)} / ${formatMoney(summary.total_expected)} · Reste : ${formatMoney(summary.total_remaining)}`
              : '—',
          },
        ]}
      />

      {/* Filtres transactions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end bg-[var(--color-bg)] p-4">
          <div className="lg:col-span-3">
          <Input
            leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
            label="Rechercher élève / reçu"
            placeholder="Nom, matricule, EDU-..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="finance-center-year"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Année scolaire
            </label>
            <select
              id="finance-center-year"
              value={effectiveYearId}
              onChange={(e) => {
                setYearId(e.target.value)
                setClassroomId('')
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {(summary?.available_years ?? []).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label} {y.is_archived ? '(archivée)' : y.is_active ? '(active)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="finance-center-classroom"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Classe
            </label>
            <select
              id="finance-center-classroom"
              value={classroomId}
              onChange={(e) => {
                setClassroomId(e.target.value)
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Toutes les classes</option>
              {(summary?.classrooms ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="finance-center-status"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Statut
            </label>
            <select
              id="finance-center-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as '' | PaymentRecordStatus)
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Tous</option>
              <option value="VALID">Valides</option>
              <option value="CANCELLED">Annulés</option>
            </select>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="finance-center-type"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Flux
            </label>
            <select
              id="finance-center-type"
              value={entryTypeFilter}
              onChange={(e) => {
                setEntryTypeFilter(e.target.value as '' | PaymentEntryType)
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Entrées & Sorties</option>
              <option value="INCOME">Entrées (Pensions)</option>
              <option value="EXPENSE">Sorties (Salaires)</option>
            </select>
          </div>

          <div className="lg:col-span-4">
          <Input
            label="Du"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value)
              setPage(1)
            }}
          />
          </div>

          <div className="lg:col-span-4">
          <Input
            label="Au"
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value)
              setPage(1)
            }}
          />
          </div>
      </div>

      {/* Livre de caisse */}
      <section>
        <div className="px-4 py-3">
          <h2 className="text-base font-bold text-[var(--color-brand-navy)]">
            Historique des transactions ({totalCount})
          </h2>
          <p className="text-xs text-[var(--color-text-muted)]">
            Les paiements annulés restent visibles pour audit.
          </p>
        </div>
        {paymentsQuery.isError ? (
          <div className="p-4">
            <Alert variant="danger">{getHumanErrorMessage(paymentsQuery.error)}</Alert>
          </div>
        ) : paymentsQuery.isLoading ? (
          <p className="p-4 text-sm text-[var(--color-text-muted)]" role="status">
            Chargement des transactions...
          </p>
        ) : transactions.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="Aucun encaissement trouvé"
              description="Aucun paiement ne correspond aux filtres sélectionnés."
            />
          </div>
        ) : (
          <>
            <div
              className="overflow-x-auto border-t border-[var(--color-ruling)]"
              tabIndex={0}
              role="region"
              aria-label="Historique des transactions"
            >
              <table className="w-full text-sm text-left">
                <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                  <tr>
                    <th scope="col" className="w-24 px-3 py-3 font-semibold border-r-2 border-[var(--color-accent)]/55">
                      Date
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">Référence</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Tiers</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Libellé</th>
                    <th scope="col" className="px-3 py-3 font-semibold text-right">Entrée</th>
                    <th scope="col" className="px-3 py-3 font-semibold text-right">Sortie</th>
                    <th scope="col" className="px-3 py-3 font-semibold">Statut</th>
                    <th scope="col" className="px-3 py-3 font-semibold text-right">Actions</th>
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
                        <th scope="row" className="px-3 py-2.5 text-xs font-medium tabular-nums whitespace-nowrap text-[var(--color-text)]">
                          {tx.receipt_number}
                        </th>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[var(--color-text)]">
                            {tx.student_name}
                          </div>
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

            <PaginationBar
              page={page}
              totalCount={totalCount}
              pageSize={15}
              hasNext={Boolean(paymentsQuery.data?.next)}
              hasPrevious={Boolean(paymentsQuery.data?.previous)}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      <ReceiptModal
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />
      <CancelPaymentModal payment={cancelTarget} onClose={() => setCancelTarget(null)} />
    </div>
  )
}
