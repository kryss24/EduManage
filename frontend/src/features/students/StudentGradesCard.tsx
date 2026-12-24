import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SequenceDto } from '../../api/generated/schema'
import type { PaginatedResponse } from '../../api/pagination'
import type { StudentGradesResponseDto } from '../../api/types/grades'
import type { SubjectDto } from '../../api/types/teachersSubjects'
import { Card, CardContent, Alert } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { StudentGradesFilters } from './StudentGradesFilters'
import { StudentGradesHeader } from './StudentGradesHeader'

interface StudentGradesCardProps {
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
  gradeSubjectId: string
  setGradeSubjectId: Dispatch<SetStateAction<string>>
  studentSubjectsQuery: UseQueryResult<PaginatedResponse<SubjectDto>, Error>
  setGradeSequenceId: Dispatch<SetStateAction<string>>
}

export function StudentGradesCard({
  passThreshold,
  studentGradesQuery,
  canDownloadReportCard,
  sequences,
  id,
  reportCardDownload,
  gradeSequenceId,
  gradeSubjectId,
  setGradeSubjectId,
  studentSubjectsQuery,
  setGradeSequenceId,
}: StudentGradesCardProps) {
  return (
    <Card>
      <StudentGradesHeader
        passThreshold={passThreshold}
        studentGradesQuery={studentGradesQuery}
        canDownloadReportCard={canDownloadReportCard}
        sequences={sequences}
        id={id}
        reportCardDownload={reportCardDownload}
        gradeSequenceId={gradeSequenceId}
      />
      <CardContent className="space-y-4">
        {reportCardDownload.error && (
          <Alert variant="warning" onClose={reportCardDownload.clearError}>
            {reportCardDownload.error}
          </Alert>
        )}
        <StudentGradesFilters
          gradeSubjectId={gradeSubjectId}
          setGradeSubjectId={setGradeSubjectId}
          studentSubjectsQuery={studentSubjectsQuery}
          gradeSequenceId={gradeSequenceId}
          setGradeSequenceId={setGradeSequenceId}
          sequences={sequences}
        />

        {studentGradesQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(studentGradesQuery.error)}</Alert>
        ) : studentGradesQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement des notes...
          </p>
        ) : (studentGradesQuery.data?.grades.length ?? 0) === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Aucune note enregistrée pour ces filtres.
          </p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th scope="col" className="py-2 pr-3">
                    Matière
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Séquence
                  </th>
                  <th scope="col" className="py-2 pr-3 text-center">
                    Coef.
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Note
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {studentGradesQuery.data?.grades.map((g) => (
                  <tr key={g.id}>
                    <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                      {g.subject_name}
                    </th>
                    <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                      Séq. {g.sequence_number}
                    </td>
                    <td className="py-2 pr-3 text-center">{g.coefficient}</td>
                    <td className="py-2 text-right font-semibold text-[var(--color-text)]">
                      {formatGradeNumber(g.value)} / 20
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
