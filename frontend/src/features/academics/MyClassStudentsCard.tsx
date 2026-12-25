import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto, SequenceDto } from '../../api/generated/schema'
import type {
  ClassroomGradesSummaryDto,
  ClassroomGradeStudentSummaryDto,
} from '../../api/types/grades'
import {
  Card,
  CardHeader,
  CardTitle,
  Input,
  CardContent,
  Alert,
  EmptyState,
  Badge,
} from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { WorkflowStatusBadge } from '../grades/WorkflowStatusBadge'

interface MyClassStudentsCardProps {
  activeClassroom: ClassroomDto
  summary: ClassroomGradesSummaryDto | undefined
  studentSearch: string
  setStudentSearch: Dispatch<SetStateAction<string>>
  sequences: SequenceDto[]
  effectiveSequenceId: string
  setSelectedSequenceId: Dispatch<SetStateAction<string>>
  summaryQuery: UseQueryResult<ClassroomGradesSummaryDto, Error>
  filteredStudents: ClassroomGradeStudentSummaryDto[]
  showRank: boolean
  showAverage: boolean
  showAppreciation: boolean
  passThreshold: number
}

export function MyClassStudentsCard({
  activeClassroom,
  summary,
  studentSearch,
  setStudentSearch,
  sequences,
  effectiveSequenceId,
  setSelectedSequenceId,
  summaryQuery,
  filteredStudents,
  showRank,
  showAverage,
  showAppreciation,
  passThreshold,
}: MyClassStudentsCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Liste et classement — {activeClassroom.name}</CardTitle>
            {summary?.workflow_status && <WorkflowStatusBadge status={summary.workflow_status} />}
          </div>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Colonnes rang, moyenne et appréciation activées lorsque fournies par l’API
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            label="Rechercher un élève"
            placeholder="Nom, matricule..."
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
          />
          {sequences.length > 0 && (
            <div>
              <label
                htmlFor="my-classes-sequence"
                className="block text-xs font-medium text-[var(--color-text)] mb-1"
              >
                Séquence
              </label>
              <select
                id="my-classes-sequence"
                value={effectiveSequenceId}
                onChange={(e) => setSelectedSequenceId(e.target.value)}
                className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                {sequences.map((seq) => (
                  <option key={seq.id} value={seq.id}>
                    Séquence {seq.number} (Trim. {seq.trimester})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {summaryQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(summaryQuery.error)}</Alert>
        ) : summaryQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement de la liste des élèves...
          </p>
        ) : filteredStudents.length === 0 ? (
          <EmptyState
            title="Aucun élève affiché"
            description="Aucun élève ne correspond à la recherche dans cette classe."
          />
        ) : (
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
                  <th scope="col" className="py-2 text-right">
                    Matières notées
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredStudents.map((st) => (
                  <tr key={st.student_id}>
                    <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                      <Link
                        to={`/students/${st.student_id}`}
                        className="hover:text-[var(--color-primary)] hover:underline"
                      >
                        {st.last_name} {st.first_name}
                      </Link>{' '}
                      <span className="text-xs font-normal text-[var(--color-text-muted)]">
                        ({st.matricule})
                      </span>
                    </th>
                    {showRank && (
                      <td className="py-2 pr-3 text-center font-semibold">
                        {st.rank !== null && st.rank !== undefined ? `#${st.rank}` : '—'}
                      </td>
                    )}
                    {showAverage && (
                      <td className="py-2 pr-3 text-right font-semibold">
                        {st.average !== null && st.average !== undefined
                          ? `${formatGradeNumber(st.average)} / 20`
                          : '—'}
                      </td>
                    )}
                    {showAppreciation && (
                      <td className="py-2 pr-3">
                        {st.appreciation ? (
                          <Badge
                            variant={(st.average ?? 0) >= passThreshold ? 'success' : 'warning'}
                          >
                            {st.appreciation}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    <td className="py-2 text-right text-xs text-[var(--color-text-muted)]">
                      {st.graded_subjects_count} / {st.total_subjects_count}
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
