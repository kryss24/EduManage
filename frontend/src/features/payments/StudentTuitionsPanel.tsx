import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { PaymentTransactionDto, StudentTuitionStatus } from '../../api/types/payments'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  PaginationBar,
} from '../../components/ui'
import { formatDateFr, formatDateTimeFr, formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { useStudentTuitionsQuery, useStudentTuitionStatusQuery } from './hooks'
import { CancelPaymentModal, RecordPaymentModal } from './PaymentActionModals'
import {
  InstallmentStatusBadge,
  PaymentRecordStatusBadge,
  StudentTuitionStatusBadge,
} from './PaymentStatusBadges'
import { ReceiptModal } from './ReceiptModal'

export function StudentTuitionsPanel({
  initialStudentId = '',
}: {
  initialStudentId?: string
}) {
  const { permissions } = useAuth()
  const canWritePayment = hasFeatureAccess(permissions, 'tuition_payments', 'E')
  const canAdminPayments = hasFeatureAccess(permissions, 'tuition_payments', 'A')

  const [yearId, setYearId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | StudentTuitionStatus>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId)

  const [recordModalState, setRecordModalState] = useState<{
    open: boolean
    installmentId?: string
  }>({ open: false })
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<PaymentTransactionDto | null>(null)

  const listQuery = useStudentTuitionsQuery({
    page,
    page_size: 10,
    academic_year: yearId || undefined,
    classroom: classroomId || undefined,
    status: statusFilter || undefined,
    search: search.trim() || undefined,
  })

  const studentsData = listQuery.data
  const effectiveYearId = yearId || studentsData?.academic_year || ''
  const students = studentsData?.results ?? []
  const activeStudentId = selectedStudentId || students[0]?.student || ''

  const detailQuery = useStudentTuitionStatusQuery(
    activeStudentId || undefined,
    effectiveYearId || undefined,
    Boolean(activeStudentId),
  )
  const detail = detailQuery.data

  const canRecordForStudent = Boolean(
    canWritePayment &&
      detail &&
      detail.has_fee_config &&
      !detail.is_year_archived &&
      detail.total_remaining > 0,
  )

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="tuitions-filter-year"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
            >
              Année scolaire
            </label>
            <select
              id="tuitions-filter-year"
              value={effectiveYearId}
              onChange={(e) => {
                setYearId(e.target.value)
                setClassroomId('')
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {(studentsData?.available_years ?? []).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label} {y.is_archived ? '(archivée)' : y.is_active ? '(active)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tuitions-filter-classroom"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
            >
              Classe
            </label>
            <select
              id="tuitions-filter-classroom"
              value={classroomId}
              onChange={(e) => {
                setClassroomId(e.target.value)
                setSelectedStudentId('')
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Toutes les classes</option>
              {(studentsData?.classrooms ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="tuitions-filter-status"
              className="block text-xs font-medium text-[var(--color-text)] mb-1"
            >
              État de pension
            </label>
            <select
              id="tuitions-filter-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as '' | StudentTuitionStatus)
                setSelectedStudentId('')
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Tous les statuts</option>
              <option value="OVERDUE">En retard</option>
              <option value="PARTIAL">Partiel</option>
              <option value="PENDING">À échoir</option>
              <option value="PAID">Payé</option>
              <option value="UNCONFIGURED">Non configurée</option>
            </select>
          </div>

          <Input
            label="Rechercher un élève"
            placeholder="Nom, prénom, matricule..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setSelectedStudentId('')
              setPage(1)
            }}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Élèves ({studentsData?.count ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {listQuery.isError ? (
              <Alert variant="danger">{getHumanErrorMessage(listQuery.error)}</Alert>
            ) : listQuery.isLoading ? (
              <p className="text-sm text-[var(--color-text-muted)]" role="status">
                Chargement des élèves...
              </p>
            ) : students.length === 0 ? (
              <EmptyState
                title="Aucun élève trouvé"
                description="Ajustez vos filtres ou la recherche par nom/matricule."
              />
            ) : (
              <>
                <ul className="divide-y divide-[var(--color-border)]">
                  {students.map((st) => {
                    const isSelected = st.student === activeStudentId
                    return (
                      <li key={st.student} className="py-2 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(st.student)}
                          className={`w-full text-left rounded-lg px-3 py-2.5 border transition-colors ${
                            isSelected
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/40'
                              : 'border-transparent hover:bg-[var(--color-surface-muted)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-[var(--color-text)]">
                              {st.last_name} {st.first_name}
                            </span>
                            <StudentTuitionStatusBadge status={st.overall_status} />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mt-1 text-xs text-[var(--color-text-muted)]">
                            <span>
                              {st.matricule} · {st.classroom_name}
                            </span>
                            <span>
                              Reste :{' '}
                              <strong className="text-[var(--color-text)]">
                                {st.has_fee_config ? formatMoney(st.total_remaining) : '—'}
                              </strong>
                            </span>
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <PaginationBar
                  page={page}
                  totalCount={studentsData?.count ?? 0}
                  pageSize={10}
                  hasNext={Boolean(studentsData?.next)}
                  hasPrevious={Boolean(studentsData?.previous)}
                  onPageChange={setPage}
                />
              </>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-7 space-y-4">
          {detailQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(detailQuery.error)}</Alert>
          ) : detailQuery.isLoading ? (
            <Card>
              <CardContent className="p-6">
                <p className="text-sm text-[var(--color-text-muted)]" role="status">
                  Chargement de la fiche pension...
                </p>
              </CardContent>
            </Card>
          ) : !detail ? (
            <EmptyState
              title="Sélectionnez un élève"
              description="Choisissez un élève dans la liste pour consulter ses tranches et encaisser un paiement."
            />
          ) : (
            <>
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>
                        Fiche pension — {detail.first_name} {detail.last_name}
                      </CardTitle>
                      <StudentTuitionStatusBadge status={detail.overall_status} />
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] mt-1">
                      {detail.matricule} · {detail.classroom_name} · Année {detail.academic_year_label} ·
                      Date référence ({detail.school_timezone}) : {detail.reference_date}
                    </p>
                  </div>
                  {canRecordForStudent && (
                    <Button
                      type="button"
                      onClick={() => setRecordModalState({ open: true })}
                    >
                      Enregistrer un paiement
                    </Button>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  {detail.is_year_archived && (
                    <Alert variant="warning">
                      Année scolaire archivée : les encaissements et annulations sont bloqués.
                    </Alert>
                  )}

                  {!detail.has_fee_config ? (
                    <Alert variant="info">
                      La pension de la classe {detail.classroom_name} n’est pas encore configurée
                      pour l’année {detail.academic_year_label}.
                    </Alert>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
                          <p className="text-xs text-[var(--color-text-muted)]">Total dû</p>
                          <p className="text-lg font-bold text-[var(--color-text)]">
                            {formatMoney(detail.total_due)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
                          <p className="text-xs text-[var(--color-text-muted)]">Total payé</p>
                          <p className="text-lg font-bold text-emerald-700">
                            {formatMoney(detail.total_paid)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
                          <p className="text-xs text-[var(--color-text-muted)]">Reste à payer</p>
                          <p className="text-lg font-bold text-[var(--color-danger)]">
                            {formatMoney(detail.total_remaining)}
                          </p>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                            <tr>
                              <th scope="col" className="py-2 pr-3">Tranche</th>
                              <th scope="col" className="py-2 pr-3">Échéance</th>
                              <th scope="col" className="py-2 pr-3 text-right">Dû</th>
                              <th scope="col" className="py-2 pr-3 text-right">Payé</th>
                              <th scope="col" className="py-2 pr-3 text-right">Reste</th>
                              <th scope="col" className="py-2 pr-3">Statut</th>
                              <th scope="col" className="py-2 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border)]">
                            {detail.installments.map((inst) => (
                              <tr key={inst.id}>
                                <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--color-text)]">
                                  {inst.label}
                                </th>
                                <td className="py-2.5 pr-3 text-xs text-[var(--color-text-muted)]">
                                  {formatDateFr(inst.due_date)}
                                </td>
                                <td className="py-2.5 pr-3 text-right">
                                  {formatMoney(inst.amount)}
                                </td>
                                <td className="py-2.5 pr-3 text-right text-emerald-700 font-medium">
                                  {formatMoney(inst.paid_amount)}
                                </td>
                                <td className="py-2.5 pr-3 text-right font-semibold">
                                  {formatMoney(inst.remaining_amount)}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <InstallmentStatusBadge status={inst.status} />
                                </td>
                                <td className="py-2.5 text-right">
                                  {canWritePayment &&
                                    !detail.is_year_archived &&
                                    inst.remaining_amount > 0 && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        onClick={() =>
                                          setRecordModalState({
                                            open: true,
                                            installmentId: inst.id,
                                          })
                                        }
                                      >
                                        Encaisser
                                      </Button>
                                    )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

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
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                          <tr>
                            <th scope="col" className="py-2 pr-3">Reçu</th>
                            <th scope="col" className="py-2 pr-3">Date</th>
                            <th scope="col" className="py-2 pr-3">Tranche</th>
                            <th scope="col" className="py-2 pr-3">Mode</th>
                            <th scope="col" className="py-2 pr-3 text-right">Montant</th>
                            <th scope="col" className="py-2 pr-3">État</th>
                            <th scope="col" className="py-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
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
                                {PAYMENT_METHOD_LABELS[p.payment_method]}
                              </td>
                              <td
                                className={`py-2 pr-3 text-right font-semibold ${
                                  p.status === 'CANCELLED'
                                    ? 'line-through text-[var(--color-danger)]'
                                    : ''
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
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setReceiptPaymentId(p.id)}
                                  >
                                    Voir reçu
                                  </Button>
                                  {canAdminPayments &&
                                    !detail.is_year_archived &&
                                    p.status === 'VALID' && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="danger"
                                        onClick={() => setCancelTarget(p)}
                                      >
                                        Annuler
                                      </Button>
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
            </>
          )}
        </div>
      </div>

      {detail && (
        <RecordPaymentModal
          isOpen={recordModalState.open}
          studentId={detail.student}
          studentName={`${detail.first_name} ${detail.last_name}`}
          installments={detail.installments}
          initialInstallmentId={recordModalState.installmentId}
          onClose={() => setRecordModalState({ open: false })}
          onOpenReceipt={(paymentId) => setReceiptPaymentId(paymentId)}
        />
      )}

      <ReceiptModal
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />
      <CancelPaymentModal payment={cancelTarget} onClose={() => setCancelTarget(null)} />
    </div>
  )
}
