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
  PaginationBar,
  SummaryStrip,
} from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatMoney } from '../../utils/formatters'
import { useRecoveryReportQuery, useUnpaidReportQuery } from './hooks'
import { useUnpaidFilters } from './useUnpaidFilters'
import { UnpaidFilters } from './UnpaidFilters'
import { UnpaidTable } from './UnpaidTable'

export function ReportsPanel() {
  const filters = useUnpaidFilters()

  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [csvError, setCsvError] = useState<string | null>(null)

  const recoveryQuery = useRecoveryReportQuery(filters.yearId || undefined)
  const recovery = recoveryQuery.data
  const effectiveYearId = filters.yearId || recovery?.academic_year || ''

  const unpaidQuery = useUnpaidReportQuery(
    {
      academic_year: effectiveYearId || undefined,
      classroom: filters.classroomId || undefined,
      installment_label: filters.installmentLabel || undefined,
      overdue_only: filters.overdueOnly,
      search: filters.search.trim() || undefined,
      page: filters.page,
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
        classroom: filters.classroomId || undefined,
        installment_label: filters.installmentLabel || undefined,
        overdue_only: filters.overdueOnly,
        search: filters.search.trim() || undefined,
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
          <SummaryStrip
            framed
            items={[
              {
                label: 'Taux de recouvrement global',
                value: `${recovery.overall_recovery_rate.toLocaleString('fr-FR')} %`,
                progress: recovery.overall_recovery_rate,
                note: `${formatMoney(recovery.total_collected)} encaissés sur ${formatMoney(recovery.total_expected)}`,
              },
              {
                label: 'Total des impayés',
                value: (
                  <span className="text-[var(--color-danger)]">
                    {formatMoney(recovery.total_remaining)}
                  </span>
                ),
                note: `Année ${recovery.academic_year_label}`,
              },
              {
                label: 'Élèves concernés',
                value: unpaidData?.summary.students_count ?? '—',
                note: unpaidData
                  ? `Dont en retard échu : ${formatMoney(unpaidData.summary.total_overdue)}`
                  : '—',
              },
            ]}
          />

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

          <UnpaidFilters
            effectiveYearId={effectiveYearId}
            filters={filters}
            recovery={recovery}
            unpaidData={unpaidData}
          />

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
              <UnpaidTable unpaidRows={unpaidRows} />
              <PaginationBar
                page={filters.page}
                totalCount={unpaidData?.count ?? 0}
                pageSize={15}
                hasNext={Boolean(unpaidData?.next)}
                hasPrevious={Boolean(unpaidData?.previous)}
                onPageChange={filters.setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
