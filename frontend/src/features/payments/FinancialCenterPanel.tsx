import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { LedgerFilterParams } from '../../api/resources/payments'
import type { PaymentTransactionDto } from '../../api/types/payments'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, EmptyState, PaginationBar, SummaryStrip } from '../../components/ui'
import { formatDateFr, formatMoney } from '../../utils/formatters'
import { usePaymentsQuery, usePaymentSummaryQuery } from './hooks'
import { CancelPaymentModal } from './PaymentActionModals'
import { ReceiptModal } from './ReceiptModal'
import { useLedgerFilters } from './useLedgerFilters'
import { LedgerFilters } from './LedgerFilters'
import { LedgerExportButton } from './LedgerExportButton'
import { LedgerTable } from './LedgerTable'

export function FinancialCenterPanel({
  onSelectStudent,
}: {
  onSelectStudent: (studentId: string) => void
}) {
  const { permissions } = useAuth()
  const canAdminPayments = hasFeatureAccess(permissions, 'tuition_payments', 'A')
  const canExport = hasFeatureAccess(permissions, 'financial_reports', 'L')
  const filters = useLedgerFilters()

  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<PaymentTransactionDto | null>(null)

  const summaryQuery = usePaymentSummaryQuery({
    academic_year: filters.yearId || undefined,
    classroom: filters.classroomId || undefined,
  })
  const summary = summaryQuery.data
  const effectiveYearId = filters.yearId || summary?.academic_year || ''

  const ledgerParams: LedgerFilterParams = {
    academic_year: effectiveYearId || undefined,
    classroom: filters.classroomId || undefined,
    status: filters.statusFilter || undefined,
    entry_type: filters.entryTypeFilter || undefined,
    date_from: filters.dateFrom || undefined,
    date_to: filters.dateTo || undefined,
    search: filters.search.trim() || undefined,
    ordering: '-paid_at',
  }
  const paymentsQuery = usePaymentsQuery(
    { ...ledgerParams, page: filters.page, page_size: 15 },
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
      <LedgerFilters filters={filters} effectiveYearId={effectiveYearId} summary={summary} />

      {/* Livre de caisse */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h2 className="text-base font-bold text-[var(--color-brand-navy)]">
              Historique des transactions ({totalCount})
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Les paiements annulés restent visibles pour audit.
            </p>
          </div>
          {canExport && totalCount > 0 && <LedgerExportButton params={ledgerParams} />}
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
            <LedgerTable
              transactions={transactions}
              setReceiptPaymentId={setReceiptPaymentId}
              onSelectStudent={onSelectStudent}
              canAdminPayments={canAdminPayments}
              setCancelTarget={setCancelTarget}
            />

            <PaginationBar
              page={filters.page}
              totalCount={totalCount}
              pageSize={15}
              hasNext={Boolean(paymentsQuery.data?.next)}
              hasPrevious={Boolean(paymentsQuery.data?.previous)}
              onPageChange={filters.setPage}
            />
          </>
        )}
      </section>

      <ReceiptModal paymentId={receiptPaymentId} onClose={() => setReceiptPaymentId(null)} />
      <CancelPaymentModal payment={cancelTarget} onClose={() => setCancelTarget(null)} />
    </div>
  )
}
