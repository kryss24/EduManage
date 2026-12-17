import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadPaymentReceiptPdf } from '../../api/resources/documents'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ChartCard,
  EmptyState,
} from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatDateFr, formatDateTimeFr, formatMoney } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useStudentTuitionStatusQuery } from '../payments/hooks'
import {
  PaymentRecordStatusBadge,
  StudentTuitionStatusBadge,
} from '../payments/PaymentStatusBadges'
import { useParentChildOverviewQuery, useParentChildrenQuery } from './hooks'
import { ParentChildSelector } from './ParentChildSelector'

export function ParentHomePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedSequenceId, setSelectedSequenceId] = useState('')
  const [showReceipts, setShowReceipts] = useState(false)
  const [downloadingPaymentId, setDownloadingPaymentId] = useState<string | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)

  const childrenQuery = useParentChildrenQuery()
  const childrenList = childrenQuery.data?.results ?? []
  const paramChild = searchParams.get('child') ?? ''
  const activeChildId =
    (paramChild && childrenList.some((c) => c.student_id === paramChild) && paramChild) ||
    childrenList[0]?.student_id ||
    ''

  const overviewQuery = useParentChildOverviewQuery(
    activeChildId || undefined,
    selectedSequenceId || undefined,
  )
  const overview = overviewQuery.data

  const tuitionQuery = useStudentTuitionStatusQuery(
    activeChildId || undefined,
    overview?.child.academic_year || undefined,
    Boolean(activeChildId && showReceipts),
  )

  const handleSelectChild = (studentId: string) => {
    setSelectedSequenceId('')
    setShowReceipts(false)
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('child', studentId)
      return next
    })
  }

  const handleDownloadReceipt = async (paymentId: string) => {
    setDownloadingPaymentId(paymentId)
    setReceiptError(null)
    try {
      const { blob, filename } = await downloadPaymentReceiptPdf(paymentId)
      triggerBlobDownload(blob, filename)
    } catch (err) {
      setReceiptError(getHumanErrorMessage(err))
    } finally {
      setDownloadingPaymentId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[var(--color-text)]">Accueil parent</h1>
        <p className="text-xs text-[var(--color-text-muted)]">
          Suivi des résultats publiés et de la pension de vos enfants.
        </p>
      </div>

      {childrenQuery.isError && (
        <Alert variant="danger">{getHumanErrorMessage(childrenQuery.error)}</Alert>
      )}

      {childrenQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des informations de vos enfants...
        </p>
      ) : childrenList.length === 0 ? (
        <EmptyState
          title="Aucun enfant rattaché"
          description="Contactez l'administration de l'école pour associer votre compte."
        />
      ) : (
        <>
          <ParentChildSelector
            childrenList={childrenList}
            selectedStudentId={activeChildId}
            onSelect={handleSelectChild}
          />

          {overviewQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(overviewQuery.error)}</Alert>
          ) : overviewQuery.isLoading || !overview ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement de la synthèse...
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--color-text)] truncate">
                    {overview.child.first_name} {overview.child.last_name}
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {overview.child.classroom_name} · {overview.child.academic_year_label}
                  </p>
                </div>

                {overview.sequences.length > 0 && (
                  <div>
                    <label htmlFor="parent-home-seq" className="sr-only">
                      Séquence
                    </label>
                    <select
                      id="parent-home-seq"
                      value={overview.selected_sequence?.id ?? ''}
                      onChange={(e) => setSelectedSequenceId(e.target.value)}
                      className="min-h-10 border border-[var(--color-border)] rounded-lg px-2.5 py-1.5 text-xs bg-[var(--color-surface)] text-[var(--color-text)]"
                    >
                      {overview.sequences.map((seq) => (
                        <option key={seq.id} value={seq.id}>
                          Séq. {seq.number} {seq.is_published ? '(publiée)' : '(non publiée)'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {overview.selected_sequence && !overview.selected_sequence.is_published ? (
                <Alert variant="info">
                  Les notes de la Séquence {overview.selected_sequence.number} ne sont pas encore
                  publiées.
                </Alert>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-[var(--color-text-muted)]">Moyenne générale</p>
                      <p className="mt-1 text-lg font-bold text-[var(--color-primary)]">
                        {overview.overall_average !== null
                          ? `${formatGradeNumber(overview.overall_average)} / 20`
                          : '—'}
                      </p>
                      {overview.appreciation && (
                        <Badge variant="success" className="mt-1">
                          {overview.appreciation}
                        </Badge>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-[var(--color-text-muted)]">Rang</p>
                      <p className="mt-1 text-lg font-bold text-[var(--color-text)]">
                        {overview.rank !== null ? `#${overview.rank}` : '—'}
                        {overview.class_size > 0 ? (
                          <span className="text-xs font-normal text-[var(--color-text-muted)]">
                            {' '}
                            / {overview.class_size}
                          </span>
                        ) : null}
                      </p>
                      <Link
                        to={`/parent/results?child=${encodeURIComponent(overview.child.student_id)}`}
                        className="mt-1 inline-block text-xs font-medium text-[var(--color-primary)] hover:underline"
                      >
                        Détail des notes →
                      </Link>
                    </CardContent>
                  </Card>
                </div>
              )}

              {overview.recent_grades.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Notes récentes (publiées)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="divide-y divide-[var(--color-border)] text-sm">
                      {overview.recent_grades.map((g) => (
                        <li
                          key={g.subject_id}
                          className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                        >
                          <span className="font-medium text-[var(--color-text)] truncate">
                            {g.subject_name}{' '}
                            <span className="text-xs text-[var(--color-text-muted)]">
                              (coef. {g.coefficient})
                            </span>
                          </span>
                          <span className="shrink-0 font-bold text-[var(--color-text)]">
                            {formatGradeNumber(g.value)} / 20
                          </span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}

              {overview.evolution.length > 0 && (
                <ChartCard
                  title="Évolution par séquence"
                  subtitle="Séquences publiées uniquement"
                  type="line"
                  labels={overview.evolution.map((pt) => pt.label)}
                  datasets={[
                    {
                      label: 'Moyenne (/20)',
                      data: overview.evolution.map((pt) => pt.average),
                      color: '#16a34a',
                    },
                  ]}
                  yMin={0}
                  yMax={20}
                  valueSuffix=" / 20"
                  ariaLabel="Évolution de la moyenne de votre enfant"
                />
              )}

              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Pension scolaire</CardTitle>
                  <StudentTuitionStatusBadge status={overview.tuition_summary.overall_status} />
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[var(--color-bg)] p-2.5 border border-[var(--color-border)]">
                      <p className="text-[var(--color-text-muted)]">Payé</p>
                      <p className="font-bold text-emerald-700 text-sm">
                        {formatMoney(overview.tuition_summary.total_paid)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[var(--color-bg)] p-2.5 border border-[var(--color-border)]">
                      <p className="text-[var(--color-text-muted)]">Reste à payer</p>
                      <p className="font-bold text-[var(--color-danger)] text-sm">
                        {formatMoney(overview.tuition_summary.total_remaining)}
                      </p>
                    </div>
                  </div>

                  {overview.tuition_summary.next_installment && (
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Prochaine échéance :{' '}
                      <strong className="text-[var(--color-text)]">
                        {overview.tuition_summary.next_installment.label}
                      </strong>{' '}
                      — {formatMoney(overview.tuition_summary.next_installment.remaining_amount)}{' '}
                      avant le {formatDateFr(overview.tuition_summary.next_installment.due_date)}
                    </p>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    onClick={() => setShowReceipts((prev) => !prev)}
                  >
                    {showReceipts ? 'Masquer les reçus' : 'Voir les reçus de paiement'}
                  </Button>

                  {receiptError && <Alert variant="danger">{receiptError}</Alert>}

                  {showReceipts && (
                    <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
                      {tuitionQuery.isLoading ? (
                        <p className="text-xs text-[var(--color-text-muted)]" role="status">
                          Chargement des reçus...
                        </p>
                      ) : tuitionQuery.isError ? (
                        <Alert variant="danger">{getHumanErrorMessage(tuitionQuery.error)}</Alert>
                      ) : (tuitionQuery.data?.payments.length ?? 0) === 0 ? (
                        <p className="text-xs text-[var(--color-text-muted)]">
                          Aucun reçu disponible pour le moment.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {tuitionQuery.data!.payments.map((p) => (
                            <li
                              key={p.id}
                              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2.5 text-xs space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-[var(--color-text)]">
                                  {p.receipt_number}
                                </span>
                                <PaymentRecordStatusBadge status={p.status} />
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[var(--color-text-muted)]">
                                <span>
                                  {p.installment_label} · {formatDateTimeFr(p.paid_at)}
                                </span>
                                <strong className="text-[var(--color-text)]">
                                  {formatMoney(p.amount)}
                                </strong>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                isLoading={downloadingPaymentId === p.id}
                                onClick={() => void handleDownloadReceipt(p.id)}
                              >
                                Télécharger le reçu (PDF)
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  )
}
