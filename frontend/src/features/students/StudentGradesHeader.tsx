import type { UseQueryResult } from '@tanstack/react-query'
import type { SequenceDto } from '../../api/generated/schema'
import type { StudentGradesResponseDto } from '../../api/types/grades'
import { CardHeader, CardTitle, Badge, Button } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'

interface StudentGradesHeaderProps {
  passThreshold: number
  studentGradesQuery: UseQueryResult<StudentGradesResponseDto, Error>
  canDownloadReportCard: boolean
  sequences: SequenceDto[]
  id: string | undefined
  reportCardDownload: {
    download: (studentId: string, sequenceId: string) => Promise<void>
    isDownloading: boolean
    error: string | null
    clearError: () => void
  }
  gradeSequenceId: string
}

export function StudentGradesHeader({
  passThreshold,
  studentGradesQuery,
  canDownloadReportCard,
  sequences,
  id,
  reportCardDownload,
  gradeSequenceId,
}: StudentGradesHeaderProps) {
  return (
    <CardHeader className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <CardTitle>Relevé de notes</CardTitle>
        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
          Moyenne pondérée provisoire · note de passage {passThreshold}/20
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {studentGradesQuery.data &&
          studentGradesQuery.data.average !== undefined &&
          studentGradesQuery.data.average !== null && (
            <>
              <Badge variant="info">
                Moy. {formatGradeNumber(studentGradesQuery.data.average)} / 20
                {studentGradesQuery.data.average_is_provisional ? ' (provisoire)' : ''}
              </Badge>
              {studentGradesQuery.data.pass_status && (
                <Badge
                  variant={studentGradesQuery.data.pass_status === 'PASS' ? 'success' : 'danger'}
                >
                  {studentGradesQuery.data.pass_status === 'PASS' ? 'Réussi' : 'Échoué'}
                </Badge>
              )}
            </>
          )}
        {canDownloadReportCard && sequences.length > 0 && id && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            isLoading={reportCardDownload.isDownloading}
            onClick={() => {
              const targetSeq = gradeSequenceId || sequences[0]?.id
              if (targetSeq) {
                void reportCardDownload.download(id, targetSeq)
              }
            }}
          >
            Télécharger le bulletin (PDF)
          </Button>
        )}
      </div>
    </CardHeader>
  )
}
