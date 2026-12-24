import type { GradeWorkflowDetailDto } from '../../api/types/grades'
import { Badge } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'

interface WorkflowStudentsTableProps {
  detail: GradeWorkflowDetailDto
}

export function WorkflowStudentsTable({ detail }: WorkflowStudentsTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th scope="col" className="py-2 pr-3">
              Rang
            </th>
            <th scope="col" className="py-2 pr-3">
              Élève
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Matières
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Moyenne
            </th>
            <th scope="col" className="py-2">
              Appréciation
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {detail.students.map((st) => (
            <tr key={st.student_id}>
              <td className="py-2 pr-3 font-semibold text-[var(--color-text)]">
                {st.rank !== null && st.rank !== undefined ? `#${st.rank}` : '—'}
              </td>
              <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                {st.last_name} {st.first_name}{' '}
                <span className="text-xs font-normal text-[var(--color-text-muted)]">
                  ({st.matricule})
                </span>
              </th>
              <td className="py-2 pr-3 text-right text-xs text-[var(--color-text-muted)]">
                {st.graded_subjects_count} / {st.total_subjects_count}
              </td>
              <td className="py-2 pr-3 text-right font-semibold">
                {st.average !== null && st.average !== undefined
                  ? `${formatGradeNumber(st.average)} / 20`
                  : '—'}
              </td>
              <td className="py-2">
                {st.appreciation ? (
                  <Badge variant={(st.average ?? 0) >= 10 ? 'success' : 'warning'}>
                    {st.appreciation}
                  </Badge>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
