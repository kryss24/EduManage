import type { GradeWorkflowDetailDto } from '../../api/types/grades'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { GradeStatusBadge } from './GradeStatusBadge'
import { OwnChild, OwnGrades } from './OwnGrades'

interface WorkflowSubjectsTableProps {
  detail: GradeWorkflowDetailDto
}

export function WorkflowSubjectsTable({ detail }: WorkflowSubjectsTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th scope="col" className="py-2 pr-3">
              Matière
            </th>
            <th scope="col" className="py-2 pr-3">
              Enseignant
            </th>
            <th scope="col" className="py-2 pr-3">
              État
            </th>
            <th scope="col" className="py-2 text-right">
              Moyenne
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {detail.subjects.map((subj) => (
            <tr key={subj.subject}>
              <th scope="row" className="py-2 pr-3 font-medium">
                {subj.subject_name} (coef. {subj.coefficient})
              </th>
              <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                {subj.teacher_name} {subj.own_grades && <OwnGrades />}{' '}
                {subj.own_child && <OwnChild />}
              </td>
              <td className="py-2 pr-3">
                <GradeStatusBadge status={subj.entry_status} />{' '}
                <span className="text-xs text-[var(--color-text-muted)] ml-1">
                  {subj.graded_count}/{subj.total_students}
                </span>
              </td>
              <td className="py-2 text-right font-medium">
                {subj.class_average !== null
                  ? `${formatGradeNumber(subj.class_average)} / 20`
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
