import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto, SequenceDto } from '../../api/generated/schema'
import type { ReportCardExportJobDto } from '../../api/types/documents'
import type { ClassroomGradesSummaryDto } from '../../api/types/grades'
import { Card, CardContent, Alert, Button } from '../../components/ui'
import { ClassroomRankingHeader } from './ClassroomRankingHeader'
import { ClassroomRankingTable } from './ClassroomRankingTable'

interface ClassroomRankingCardProps {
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
  studentPdfDownload: {
    download: (studentId: string, sequenceId: string) => Promise<void>
    isDownloading: boolean
    error: string | null
    clearError: () => void
  }
  passThreshold: number
}

export function ClassroomRankingCard({
  classroomGradesQuery,
  canDownloadReportCards,
  effectiveSequenceId,
  batchExport,
  classroom,
  sequences,
  setSelectedSequenceId,
  studentPdfDownload,
  passThreshold,
}: ClassroomRankingCardProps) {
  return (
    <Card id="classement">
      <ClassroomRankingHeader
        classroomGradesQuery={classroomGradesQuery}
        canDownloadReportCards={canDownloadReportCards}
        effectiveSequenceId={effectiveSequenceId}
        batchExport={batchExport}
        classroom={classroom}
        sequences={sequences}
        setSelectedSequenceId={setSelectedSequenceId}
      />
      <CardContent className="space-y-4">
        {studentPdfDownload.error && (
          <Alert variant="warning" onClose={studentPdfDownload.clearError}>
            {studentPdfDownload.error}
          </Alert>
        )}

        {(batchExport.job || batchExport.error) && (
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--color-text)]">
                Export groupé des bulletins{' '}
                {batchExport.job ? `(${batchExport.job.progress} %)` : ''}
              </span>
              <div className="flex items-center gap-2">
                {batchExport.error && batchExport.job && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={batchExport.retryPoll}
                  >
                    Reprendre
                  </Button>
                )}
                {batchExport.job?.status === 'COMPLETED' && (
                  <Button
                    type="button"
                    size="sm"
                    isLoading={batchExport.isDownloadingFile}
                    onClick={() => void batchExport.downloadArchive()}
                  >
                    Télécharger l’archive
                  </Button>
                )}
              </div>
            </div>
            {batchExport.job && (
              <div
                role="progressbar"
                aria-label="Progression de l’export des bulletins"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={batchExport.job.progress}
                className="w-full h-2 rounded-full bg-[var(--color-surface)] overflow-hidden border border-[var(--color-border)]"
              >
                <div
                  className="h-full bg-[var(--color-primary)] transition-all"
                  style={{ width: `${batchExport.job.progress}%` }}
                />
              </div>
            )}
            {batchExport.error && <Alert variant="danger">{batchExport.error}</Alert>}
          </div>
        )}
        {classroomGradesQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement de la synthèse de classe...
          </p>
        ) : classroomGradesQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(classroomGradesQuery.error)}</Alert>
        ) : !classroomGradesQuery.data || classroomGradesQuery.data.students.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Aucune donnée de notes disponible pour cette classe.
          </p>
        ) : (
          (() => {
            const summary = classroomGradesQuery.data
            const showAverage = summary.students.some(
              (s) => s.average !== undefined && s.average !== null,
            )
            const showRank = summary.students.some((s) => s.rank !== undefined && s.rank !== null)
            const showAppreciation = summary.students.some(
              (s) =>
                s.appreciation !== undefined && s.appreciation !== null && s.appreciation !== '',
            )
            const sortedStudents = showRank
              ? summary.students.slice().sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
              : summary.students
            const rankedWithAvg = summary.students.filter(
              (s) => s.average !== undefined && s.average !== null,
            )
            const passCount = rankedWithAvg.filter((s) => (s.average ?? 0) >= passThreshold).length
            const passRate =
              rankedWithAvg.length > 0
                ? Math.round((passCount / rankedWithAvg.length) * 1000) / 10
                : null
            return (
              <div className="space-y-3">
                {passRate !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs">
                    <span className="text-[var(--color-text-muted)]">
                      Taux de réussite (seuil {passThreshold}/20)
                    </span>
                    <span className="font-bold text-[var(--color-primary)]">
                      {passRate.toLocaleString('fr-FR')} % ({passCount}/{rankedWithAvg.length})
                    </span>
                  </div>
                )}
                <ClassroomRankingTable
                  showRank={showRank}
                  showAverage={showAverage}
                  showAppreciation={showAppreciation}
                  canDownloadReportCards={canDownloadReportCards}
                  effectiveSequenceId={effectiveSequenceId}
                  sortedStudents={sortedStudents}
                  passThreshold={passThreshold}
                  studentPdfDownload={studentPdfDownload}
                />
              </div>
            )
          })()
        )}
      </CardContent>
    </Card>
  )
}
