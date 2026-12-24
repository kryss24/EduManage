import { Link } from 'react-router-dom'
import type { ClassroomGradeStudentSummaryDto } from '../../api/types/grades'
import { Badge, Button } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'

interface ClassroomRankingTableProps {
  showRank: boolean
  showAverage: boolean
  showAppreciation: boolean
  canDownloadReportCards: boolean
  effectiveSequenceId: string
  sortedStudents: ClassroomGradeStudentSummaryDto[]
  passThreshold: number
  studentPdfDownload: {
    download: (studentId: string, sequenceId: string) => Promise<void>
    isDownloading: boolean
    error: string | null
    clearError: () => void
  }
}

export function ClassroomRankingTable({
  showRank,
  showAverage,
  showAppreciation,
  canDownloadReportCards,
  effectiveSequenceId,
  sortedStudents,
  passThreshold,
  studentPdfDownload,
}: ClassroomRankingTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
      <table className="w-full text-sm text-left">
        <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
          <tr>
            <th scope="col" className="py-2 pr-3">
              Élève
            </th>
            {showRank && (
              <th scope="col" className="py-2 pr-3 text-center">
                Rang
              </th>
            )}
            {showAverage && (
              <th scope="col" className="py-2 pr-3 text-right">
                Moyenne
              </th>
            )}
            {showAppreciation && (
              <th scope="col" className="py-2 pr-3">
                Appréciation
              </th>
            )}
            <th scope="col" className="py-2 pr-3 text-right">
              Matières notées
            </th>
            {canDownloadReportCards && effectiveSequenceId && (
              <th scope="col" className="py-2 text-right">
                Bulletin
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)]">
          {sortedStudents.map((st) => (
            <tr key={st.student_id}>
              <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                <Link
                  to={`/students/${st.student_id}`}
                  className="hover:text-[var(--color-primary)] hover:underline"
                >
                  {st.last_name} {st.first_name}
                </Link>
              </th>
              {showRank && (
                <td className="py-2 pr-3 text-center">
                  {st.rank !== null && st.rank !== undefined ? `#${st.rank}` : '—'}
                </td>
              )}
              {showAverage && (
                <td className="py-2 pr-3 text-right font-semibold text-[var(--color-text)]">
                  {st.average !== null && st.average !== undefined
                    ? `${formatGradeNumber(st.average)} / 20`
                    : '—'}
                </td>
              )}
              {showAppreciation && (
                <td className="py-2 pr-3">
                  {st.appreciation ? (
                    <Badge variant={(st.average ?? 0) >= passThreshold ? 'success' : 'warning'}>
                      {st.appreciation}
                    </Badge>
                  ) : (
                    '—'
                  )}
                </td>
              )}
              <td className="py-2 pr-3 text-right text-xs text-[var(--color-text-muted)]">
                {st.graded_subjects_count} / {st.total_subjects_count}
              </td>
              {canDownloadReportCards && effectiveSequenceId && (
                <td className="py-2 text-right">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={studentPdfDownload.isDownloading}
                    onClick={() =>
                      void studentPdfDownload.download(st.student_id, effectiveSequenceId)
                    }
                  >
                    Bulletin PDF
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
