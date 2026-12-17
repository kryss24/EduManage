import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  PaymentEntryType,
  PaymentRecordStatus,
  PaymentTransactionDto,
} from '../../api/types/payments'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  PaginationBar,
} from '../../components/ui'
import { formatDateTimeFr, formatMoney } from '../../utils/formatters'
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
    <div className="space-y-6">
      {summaryQuery.isError && (
        <Alert variant="danger">{getHumanErrorMessage(summaryQuery.error)}</Alert>
      )}

      {/* Cartes KPI encaissements et sorties salaires */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              Encaissements du jour
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-primary)]">
              {summary ? formatMoney(summary.today_collected) : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Date locale ({summary?.school_timezone ?? 'Africa/Douala'}) :{' '}
              {summary?.reference_date ?? '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              Encaissements du mois
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-text)]">
              {summary ? formatMoney(summary.month_collected) : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {summary
                ? `${summary.active_payments_count} paiement${
                    summary.active_payments_count > 1 ? 's' : ''
                  } valide${summary.active_payments_count > 1 ? 's' : ''} · ${
                    summary.cancelled_payments_count
                  } annulé${summary.cancelled_payments_count > 1 ? 's' : ''}`
                : '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              Sorties salaires du mois
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-warning)]">
              {summary ? formatMoney(summary.month_expenses ?? 0) : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Rémunérations versées aux enseignants
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              Taux de recouvrement
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-info)]">
              {summary ? `${summary.collection_rate.toLocaleString('fr-FR')} %` : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {summary
                ? `${formatMoney(summary.total_collected)} / ${formatMoney(summary.total_expected)} · Reste : ${formatMoney(summary.total_remaining)}`
                : '—'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filtres transactions */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
          <div>
            <label
              htmlFor="finance-center-year"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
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
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {(summary?.available_years ?? []).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label} {y.is_archived ? '(archivée)' : y.is_active ? '(active)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="finance-center-classroom"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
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
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Toutes les classes</option>
              {(summary?.classrooms ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="finance-center-status"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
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
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Tous</option>
              <option value="VALID">Valides</option>
              <option value="CANCELLED">Annulés</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="finance-center-type"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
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
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Entrées & Sorties</option>
              <option value="INCOME">Entrées (Pensions)</option>
              <option value="EXPENSE">Sorties (Salaires)</option>
            </select>
          </div>

          <Input
            label="Du"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value)
              setPage(1)
            }}
          />

          <Input
            label="Au"
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value)
              setPage(1)
            }}
          />

          <Input
            label="Rechercher élève / reçu"
            placeholder="Nom, matricule, EDU-..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </CardContent>
      </Card>

      {/* Historique des transactions */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Historique des transactions ({totalCount})</CardTitle>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Encaissements des pensions scolaires (les paiements annulés restent visibles pour
              audit)
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {paymentsQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(paymentsQuery.error)}</Alert>
          ) : paymentsQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement des transactions...
            </p>
          ) : transactions.length === 0 ? (
            <EmptyState
              title="Aucun encaissement trouvé"
              description="Aucun paiement ne correspond aux filtres sélectionnés."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Référence</th>
                      <th scope="col" className="py-2 pr-3">Date</th>
                      <th scope="col" className="py-2 pr-3">Flux</th>
                      <th scope="col" className="py-2 pr-3">Tiers</th>
                      <th scope="col" className="py-2 pr-3">Classe / Catégorie</th>
                      <th scope="col" className="py-2 pr-3">Libellé</th>
                      <th scope="col" className="py-2 pr-3">Mode</th>
                      <th scope="col" className="py-2 pr-3 text-right">Montant</th>
                      <th scope="col" className="py-2 pr-3">Statut</th>
                      <th scope="col" className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {transactions.map((tx) => {
                      const isExpense = tx.entry_type === 'EXPENSE'
                      return (
                        <tr key={tx.id}>
                          <th scope="row" className="py-2.5 pr-3 font-mono text-xs font-semibold text-[var(--color-text)]">
                            {tx.receipt_number}
                          </th>
                          <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                            {formatDateTimeFr(tx.paid_at)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge variant={isExpense ? 'warning' : 'success'}>
                              {isExpense ? 'Sortie' : 'Entrée'}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-[var(--color-text)]">
                              {tx.student_name}
                            </div>
                            <div className="text-xs text-[var(--color-text-muted)]">
                              {tx.student_matricule}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--color-text-muted)]">
                            {tx.classroom_name}
                          </td>
                          <td className="py-2.5 pr-3 text-[var(--color-text)]">
                            {tx.installment_label}
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                            {PAYMENT_METHOD_LABELS[tx.payment_method]}
                          </td>
                          <td
                            className={`py-2.5 pr-3 text-right font-semibold ${
                              tx.status === 'CANCELLED'
                                ? 'line-through text-[var(--color-danger)]'
                                : isExpense
                                  ? 'text-[var(--color-warning)]'
                                  : 'text-[var(--color-text)]'
                            }`}
                          >
                            {isExpense ? `-${formatMoney(tx.amount)}` : formatMoney(tx.amount)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <PaymentRecordStatusBadge status={tx.status} />
                            {tx.cancellation_reason && (
                              <p className="text-xs text-[var(--color-danger)] mt-1">
                                {tx.cancellation_reason}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            {!isExpense && (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setReceiptPaymentId(tx.id)}
                                >
                                  Reçu
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => onSelectStudent(tx.student)}
                                >
                                  Fiche
                                </Button>
                                {canAdminPayments && tx.status === 'VALID' && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="danger"
                                    onClick={() => setCancelTarget(tx)}
                                  >
                                    Annuler
                                  </Button>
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
        </CardContent>
      </Card>

      <ReceiptModal
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />
      <CancelPaymentModal payment={cancelTarget} onClose={() => setCancelTarget(null)} />
    </div>
  )
}
