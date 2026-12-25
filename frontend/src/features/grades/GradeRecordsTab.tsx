import type { UseQueryResult } from '@tanstack/react-query'
import { getHumanErrorMessage } from '../../api/errors'
import type { GradeRecordsResponseDto, GradeRecordDto } from '../../api/types/grades'
import {
  SummaryStrip,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Alert,
  EmptyState,
  PaginationBar,
} from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { GradeRecordsTable } from './GradeRecordsTable'
import type { GradesFilters } from './useGradesFilters'

interface GradeRecordsTabProps {
  recordsSummary:
    | {
        average: number | null
        average_is_provisional: boolean
        pass_threshold: number
        pass_count: number
        fail_count: number
      }
    | undefined
  passThreshold: number
  totalRecords: number
  recordsQuery: UseQueryResult<GradeRecordsResponseDto, Error>
  records: GradeRecordDto[]
  getClassroomColor: (classroomId: string) => string
  filters: GradesFilters
}

export function GradeRecordsTab({
  recordsSummary,
  passThreshold,
  totalRecords,
  recordsQuery,
  records,
  getClassroomColor,
  filters,
}: GradeRecordsTabProps) {
  return (
    <div className="space-y-4">
      {recordsSummary && (
        <SummaryStrip
          framed
          items={[
            {
              label: 'Moyenne pondérée (provisoire · à valider)',
              value:
                recordsSummary.average !== null
                  ? `${formatGradeNumber(recordsSummary.average)} / 20`
                  : '—',
            },
            {
              label: `Notes ≥ ${passThreshold}/20`,
              value: `${recordsSummary.pass_count} réussie${recordsSummary.pass_count > 1 ? 's' : ''}`,
            },
            {
              label: `Notes < ${passThreshold}/20`,
              value: `${recordsSummary.fail_count} en difficulté`,
            },
          ]}
        />
      )}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Notes enregistrées ({totalRecords})</CardTitle>
          <p className="text-xs text-[var(--color-text-muted)]">
            Note de passage : {passThreshold}/20
          </p>
        </CardHeader>
        <CardContent>
          {recordsQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(recordsQuery.error)}</Alert>
          ) : recordsQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement des notes...
            </p>
          ) : records.length === 0 ? (
            <EmptyState
              title="Aucune note enregistrée"
              description="Aucune note ne correspond aux filtres sélectionnés."
            />
          ) : (
            <>
              <GradeRecordsTable records={records} getClassroomColor={getClassroomColor} />
              <PaginationBar
                page={filters.page}
                totalCount={totalRecords}
                pageSize={20}
                hasNext={Boolean(recordsQuery.data?.next)}
                hasPrevious={Boolean(recordsQuery.data?.previous)}
                onPageChange={filters.setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
