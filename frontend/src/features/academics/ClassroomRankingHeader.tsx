import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { ClassroomDto, SequenceDto } from '../../api/generated/schema'
import type { ReportCardExportJobDto } from '../../api/types/documents'
import type { ClassroomGradesSummaryDto } from '../../api/types/grades'
import { CardHeader, CardTitle, Button } from '../../components/ui'
import { WorkflowStatusBadge } from '../grades/WorkflowStatusBadge'

interface ClassroomRankingHeaderProps {
  classroomGradesQuery: UseQueryResult<ClassroomGradesSummaryDto, Error>
  canDownloadReportCards: boolean
  effectiveSequenceId: string
  batchExport: {
    job: ReportCardExportJobDto | null
    isStarting: boolean
    isDownloadingFile: boolean
    error: string | null
    start: (classroomId: string, sequenceId: string) => Promise<void>
    retryPoll: () => void
    downloadArchive: () => Promise<void>
    reset: () => void
  }
  classroom: ClassroomDto
  sequences: SequenceDto[]
  setSelectedSequenceId: Dispatch<SetStateAction<string>>
}

export function ClassroomRankingHeader({
  classroomGradesQuery,
  canDownloadReportCards,
  effectiveSequenceId,
  batchExport,
  classroom,
  sequences,
  setSelectedSequenceId,
}: ClassroomRankingHeaderProps) {
  return (
    <CardHeader className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Classement</CardTitle>
          {classroomGradesQuery.data?.workflow_status && (
            <WorkflowStatusBadge status={classroomGradesQuery.data.workflow_status} />
          )}
        </div>
        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
          Rangs, moyennes et appréciations affichés lorsque fournis par l’API
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canDownloadReportCards && effectiveSequenceId && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            isLoading={batchExport.isStarting}
            onClick={() => void batchExport.start(classroom.id, effectiveSequenceId)}
          >
            Exporter les bulletins (PDF)
          </Button>
        )}
        {sequences.length > 0 && (
          <select
            aria-label="Séquence de la classe"
            value={effectiveSequenceId}
            onChange={(e) => {
              setSelectedSequenceId(e.target.value)
              batchExport.reset()
            }}
            className="border border-[var(--color-border)] rounded-lg px-2.5 py-1 text-xs bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            {sequences.map((seq) => (
              <option key={seq.id} value={seq.id}>
                Séquence {seq.number}
              </option>
            ))}
          </select>
        )}
      </div>
    </CardHeader>
  )
}
