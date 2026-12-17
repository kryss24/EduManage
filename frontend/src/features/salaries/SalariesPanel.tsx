import { useRef, useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { PaymentMethod } from '../../api/types/payments'
import type { SalaryPaymentStatus, TeacherSalarySummaryDto } from '../../api/types/salaries'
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
  Modal,
  PaginationBar,
} from '../../components/ui'
import { formatDateTimeFr, formatMoney, SECTION_LABELS } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import {
  usePaySalaryMutation,
  useSalaryPaymentsQuery,
  useTeacherSalariesQuery,
} from './hooks'

function generateSalaryIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `sal-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function SalariesPanel() {
  const { permissions } = useAuth()
  const canPaySalary = hasFeatureAccess(permissions, 'teacher_salaries', 'E')

  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [statusFilter, setStatusFilter] = useState<'' | SalaryPaymentStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)

  const [payTarget, setPayTarget] = useState<TeacherSalarySummaryDto | null>(null)
  const [payMonth, setPayMonth] = useState('')
  const [payAmountRaw, setPayAmountRaw] = useState('')
  const [payMethod, setPayMethod] = useState<PaymentMethod>('BANK_TRANSFER')
  const [payNote, setPayNote] = useState('')
  const [payError, setPayError] = useState<string | null>(null)
  const [payFieldErrors, setPayFieldErrors] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<string | null>(null)

  const lockRef = useRef(false)
  const idempotencyKeyRef = useRef<string | null>(null)

  const teachersQuery = useTeacherSalariesQuery({
    month,
    status: statusFilter || undefined,
    search: search.trim() || undefined,
    page,
    page_size: 12,
  })
  const historyQuery = useSalaryPaymentsQuery({
    month,
    page: historyPage,
    page_size: 10,
  })
  const payMutation = usePaySalaryMutation()

  const data = teachersQuery.data
  const teachers = data?.results ?? []
  const historyRows = historyQuery.data?.results ?? []

  const openPayModal = (teacher: TeacherSalarySummaryDto) => {
    setPayTarget(teacher)
    setPayMonth(month)
    setPayAmountRaw(teacher.monthly_salary ? String(teacher.monthly_salary) : '')
    setPayMethod('BANK_TRANSFER')
    setPayNote(`Salaire ${month}`)
    setPayError(null)
    setPayFieldErrors({})
    idempotencyKeyRef.current = null
    lockRef.current = false
  }

  const closePayModal = () => {
    setPayTarget(null)
    setPayError(null)
    setPayFieldErrors({})
    idempotencyKeyRef.current = null
    lockRef.current = false
  }

  const parsedAmount = /^\d+$/.test(payAmountRaw.trim()) ? Number(payAmountRaw.trim()) : NaN
  const isAmountValid = Number.isInteger(parsedAmount) && parsedAmount > 0

  const handlePaySubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!payTarget || lockRef.current || payMutation.isPending) return
    setPayError(null)
    setPayFieldErrors({})

    if (!isAmountValid) {
      setPayFieldErrors({ amount: 'Saisissez un montant entier positif en FCFA.' })
      return
    }
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateSalaryIdempotencyKey()
    }

    lockRef.current = true
    try {
      const created = await payMutation.mutateAsync({
        payload: {
          teacher: payTarget.teacher,
          month: payMonth || month,
          amount: parsedAmount,
          payment_method: payMethod,
          note: payNote.trim() || undefined,
        },
        idempotencyKey: idempotencyKeyRef.current,
      })
      setFeedback(
        `Salaire payé pour ${created.teacher_name} (${created.month}) — Référence ${created.reference} (${formatMoney(created.amount)}).`,
      )
      closePayModal()
    } catch (err) {
      setPayFieldErrors(extractFieldErrors(err))
      setPayError(getHumanErrorMessage(err))
    } finally {
      lockRef.current = false
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              Masse salariale configurée
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-text)]">
              {data ? formatMoney(data.total_monthly_payroll) : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">Mois ciblé : {month}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              Salaires versés ce mois
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-primary)]">
              {data ? formatMoney(data.paid_total_for_month) : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {data ? `${data.paid_count} enseignant(s) payé(s)` : '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
              En attente de versement
            </p>
            <p className="mt-2 text-2xl font-bold text-[var(--color-warning)]">
              {data ? data.unpaid_count : '—'}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Enseignants non encore réglés pour {month}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <Input
            label="Mois de paie"
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value)
              setPage(1)
              setHistoryPage(1)
            }}
          />

          <div>
            <label
              htmlFor="salaries-filter-status"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
            >
              Statut
            </label>
            <select
              id="salaries-filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as '' | SalaryPaymentStatus)
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Tous les enseignants</option>
              <option value="UNPAID">Non payés</option>
              <option value="PAID">Payés</option>
            </select>
          </div>

          <Input
            label="Rechercher un enseignant"
            placeholder="Nom, prénom, e-mail..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>État des salaires ({data?.count ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {teachersQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(teachersQuery.error)}</Alert>
          ) : teachersQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement des salaires enseignants...
            </p>
          ) : teachers.length === 0 ? (
            <EmptyState
              title="Aucun enseignant trouvé"
              description="Aucun enseignant ne correspond aux filtres sélectionnés."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Enseignant</th>
                      <th scope="col" className="py-2 pr-3">Section</th>
                      <th scope="col" className="py-2 pr-3 text-right">Salaire mensuel</th>
                      <th scope="col" className="py-2 pr-3">Statut ({month})</th>
                      <th scope="col" className="py-2 pr-3">Référence</th>
                      <th scope="col" className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {teachers.map((t) => (
                      <tr key={t.teacher}>
                        <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--color-text)]">
                          <div>
                            {t.first_name} {t.last_name}
                          </div>
                          <div className="text-xs font-normal text-[var(--color-text-muted)]">
                            {t.email}
                          </div>
                        </th>
                        <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                          {SECTION_LABELS[t.language_section]}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold">
                          {t.monthly_salary !== null ? formatMoney(t.monthly_salary) : 'Non défini'}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge variant={t.month_status === 'PAID' ? 'success' : 'warning'}>
                            {t.month_status === 'PAID' ? 'Payé' : 'Non payé'}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3 text-xs font-mono text-[var(--color-text-muted)]">
                          {t.latest_payment?.reference ?? '—'}
                        </td>
                        <td className="py-2.5 text-right">
                          {canPaySalary && t.month_status === 'UNPAID' && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openPayModal(t)}
                            >
                              Payer le salaire
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={page}
                totalCount={data?.count ?? 0}
                pageSize={12}
                hasNext={Boolean(data?.next)}
                hasPrevious={Boolean(data?.previous)}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>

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
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Référence</th>
                      <th scope="col" className="py-2 pr-3">Enseignant</th>
                      <th scope="col" className="py-2 pr-3">Mois</th>
                      <th scope="col" className="py-2 pr-3">Date</th>
                      <th scope="col" className="py-2 pr-3">Mode</th>
                      <th scope="col" className="py-2 pr-3 text-right">Montant</th>
                      <th scope="col" className="py-2">Auteur</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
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
                        <td className="py-2 pr-3 text-right font-semibold">
                          {formatMoney(row.amount)}
                        </td>
                        <td className="py-2 text-xs text-[var(--color-text-muted)]">
                          {row.recorded_by_name}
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

      <Modal
        isOpen={Boolean(payTarget)}
        onClose={closePayModal}
        title={
          payTarget
            ? `Payer le salaire — ${payTarget.first_name} ${payTarget.last_name}`
            : 'Payer le salaire'
        }
      >
        {payTarget && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            {payError && <Alert variant="danger">{payError}</Alert>}

            <Input
              label="Mois concerné"
              type="month"
              value={payMonth}
              onChange={(e) => {
                setPayMonth(e.target.value)
                idempotencyKeyRef.current = null
              }}
              error={payFieldErrors.month}
              required
            />

            <Input
              label="Montant du versement (FCFA)"
              type="text"
              inputMode="numeric"
              value={payAmountRaw}
              onChange={(e) => {
                setPayAmountRaw(e.target.value)
                idempotencyKeyRef.current = null
              }}
              error={payFieldErrors.amount}
              helperText={
                payTarget.monthly_salary !== null
                  ? `Salaire de base : ${formatMoney(payTarget.monthly_salary)}`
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
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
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
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={closePayModal}>
                Annuler
              </Button>
              <Button
                type="submit"
                isLoading={payMutation.isPending}
                disabled={!isAmountValid || payMutation.isPending}
              >
                Confirmer le paiement
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
