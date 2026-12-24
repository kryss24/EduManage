import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadUnpaidReportCsv } from '../../api/resources/reports'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ChartCard,
  EmptyState,
  Input,
  PaginationBar,
} from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatDateFr, formatMoney } from '../../utils/formatters'
import { StudentTuitionStatusBadge } from '../payments/PaymentStatusBadges'
import { useRecoveryReportQuery, useUnpaidReportQuery } from './hooks'

export function ReportsPanel() {
  const [yearId, setYearId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [installmentLabel, setInstallmentLabel] = useState('')
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [csvError, setCsvError] = useState<string | null>(null)

  const recoveryQuery = useRecoveryReportQuery(yearId || undefined)
  const recovery = recoveryQuery.data
  const effectiveYearId = yearId || recovery?.academic_year || ''

  const unpaidQuery = useUnpaidReportQuery(
    {
      academic_year: effectiveYearId || undefined,
      classroom: classroomId || undefined,
      installment_label: installmentLabel || undefined,
      overdue_only: overdueOnly,
      search: search.trim() || undefined,
      page,
      page_size: 15,
    },
    Boolean(effectiveYearId),
  )

  const unpaidData = unpaidQuery.data
  const unpaidRows = unpaidData?.results ?? []
  const configuredClassrooms = (recovery?.classrooms ?? []).filter((c) => c.configured)

  const handleExportCsv = async () => {
    setIsExportingCsv(true)
    setCsvError(null)
    try {
      const { blob, filename } = await downloadUnpaidReportCsv({
        academic_year: effectiveYearId || undefined,
        classroom: classroomId || undefined,
        installment_label: installmentLabel || undefined,
        overdue_only: overdueOnly,
        search: search.trim() || undefined,
      })
      triggerBlobDownload(blob, filename)
    } catch (err) {
      setCsvError(getHumanErrorMessage(err))
    } finally {
      setIsExportingCsv(false)
    }
  }

  return (
    <div className="space-y-6">
      {recoveryQuery.isError && (
        <Alert variant="danger">{getHumanErrorMessage(recoveryQuery.error)}</Alert>
      )}

      {recovery && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                  Taux de recouvrement global
                </p>
                <p className="mt-2 text-2xl font-bold text-[var(--color-primary)]">
                  {recovery.overall_recovery_rate.toLocaleString('fr-FR')} %
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {formatMoney(recovery.total_collected)} encaissés sur{' '}
                  {formatMoney(recovery.total_expected)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                  Total des impayés
                </p>
                <p className="mt-2 text-2xl font-bold text-[var(--color-danger)]">
                  {formatMoney(recovery.total_remaining)}
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  Année {recovery.academic_year_label}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                  Élèves concernés
                </p>
                <p className="mt-2 text-2xl font-bold text-[var(--color-text)]">
                  {unpaidData?.summary.students_count ?? '—'}
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {unpaidData
                    ? `Dont en retard échu : ${formatMoney(unpaidData.summary.total_overdue)}`
                    : '—'}
                </p>
              </CardContent>
            </Card>
          </div>

          {configuredClassrooms.length > 0 && (
            <ChartCard
              title="Taux de recouvrement par classe"
              subtitle={`Année scolaire ${recovery.academic_year_label ?? ''}`}
              type="bar"
              labels={configuredClassrooms.map((c) => c.classroom_name)}
              datasets={[
                {
                  label: 'Recouvrement (%)',
                  data: configuredClassrooms.map((c) => c.recovery_rate),
                  color: '#0b4a9a',
                },
              ]}
              yMin={0}
              yMax={100}
              valueSuffix=" %"
              ariaLabel="Graphique du taux de recouvrement par classe"
            />
          )}
        </>
      )}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Liste des impayés ({unpaidData?.count ?? 0})</CardTitle>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Filtrez par classe ou tranche puis exportez la sélection au format CSV.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            isLoading={isExportingCsv}
            onClick={() => void handleExportCsv()}
          >
            Exporter en CSV
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {csvError && <Alert variant="danger">{csvError}</Alert>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label
                htmlFor="reports-filter-year"
                className="block text-xs font-medium text-[var(--color-text)] mb-1"
              >
                Année scolaire
              </label>
              <select
                id="reports-filter-year"
                value={effectiveYearId}
                onChange={(e) => {
                  setYearId(e.target.value)
                  setClassroomId('')
                  setPage(1)
                }}
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                {(recovery?.available_years ?? []).map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.label} {y.is_archived ? '(archivée)' : y.is_active ? '(active)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="reports-filter-classroom"
                className="block text-xs font-medium text-[var(--color-text)] mb-1"
              >
                Classe
              </label>
              <select
                id="reports-filter-classroom"
                value={classroomId}
                onChange={(e) => {
                  setClassroomId(e.target.value)
                  setPage(1)
                }}
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="">Toutes les classes</option>
                {(recovery?.classrooms ?? []).map((c) => (
                  <option key={c.classroom} value={c.classroom}>
                    {c.classroom_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="reports-filter-installment"
                className="block text-xs font-medium text-[var(--color-text)] mb-1"
              >
                Tranche non soldée
              </label>
              <select
                id="reports-filter-installment"
                value={installmentLabel}
                onChange={(e) => {
                  setInstallmentLabel(e.target.value)
                  setPage(1)
                }}
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="">Toutes les tranches</option>
                {(unpaidData?.available_installment_labels ?? []).map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Rechercher un élève"
              placeholder="Nom, matricule..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />

            <label className="flex items-center gap-2 text-sm text-[var(--color-text)] pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => {
                  setOverdueOnly(e.target.checked)
                  setPage(1)
                }}
              />
              <span>En retard uniquement</span>
            </label>
          </div>

          {unpaidQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(unpaidQuery.error)}</Alert>
          ) : unpaidQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement des impayés...
            </p>
          ) : unpaidRows.length === 0 ? (
            <EmptyState
              title="Aucun impayé pour cette sélection"
              description="Toutes les pensions correspondant aux filtres sont à jour."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Élève</th>
                      <th scope="col" className="py-2 pr-3">Classe</th>
                      <th scope="col" className="py-2 pr-3">Contact tuteur</th>
                      <th scope="col" className="py-2 pr-3 text-right">Reste total</th>
                      <th scope="col" className="py-2 pr-3 text-right">Échu en retard</th>
                      <th scope="col" className="py-2 pr-3">Prochaine échéance</th>
                      <th scope="col" className="py-2">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {unpaidRows.map((row) => (
                      <tr key={row.student}>
                        <th scope="row" className="py-2 pr-3 font-medium">
                          <div>{row.student_name}</div>
                          <div className="text-xs font-normal text-[var(--color-text-muted)]">
                            {row.matricule}
                          </div>
                        </th>
                        <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                          {row.classroom_name}
                        </td>
                        <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                          {row.guardian_phone ?? '—'}
                        </td>
                        <td className="py-2 pr-3 text-right font-semibold">
                          {formatMoney(row.total_remaining)}
                        </td>
                        <td className="py-2 pr-3 text-right font-semibold text-[var(--color-danger)]">
                          {row.overdue_amount > 0 ? formatMoney(row.overdue_amount) : '0 FCFA'}
                        </td>
                        <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                          {formatDateFr(row.oldest_due_date)}
                        </td>
                        <td className="py-2">
                          <StudentTuitionStatusBadge status={row.overall_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={page}
                totalCount={unpaidData?.count ?? 0}
                pageSize={15}
                hasNext={Boolean(unpaidData?.next)}
                hasPrevious={Boolean(unpaidData?.previous)}
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
