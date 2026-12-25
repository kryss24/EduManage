import type { UseMutationResult } from '@tanstack/react-query'
import type {
  GradeWorkflowItemDto,
  GradeWorkflowDetailDto,
  GradeWorkflowTargetInput,
} from '../../api/types/grades'
import { ProgressLine } from '../../components/ui'
import { ClassroomLabel } from '../academics/ClassroomLabel'
import { WorkflowStatusBadge } from './WorkflowStatusBadge'

interface WorkflowStatusTableProps {
  workflowItems: GradeWorkflowItemDto[]
  getClassroomColor: (classroomId: string) => string
  canSubmitGrades: boolean
  submitWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowTargetInput,
    unknown
  >
  handleSubmitClassGrades: (targetClassroomId: string, targetClassName: string) => Promise<void>
}

export function WorkflowStatusTable({
  workflowItems,
  getClassroomColor,
  canSubmitGrades,
  submitWorkflow,
  handleSubmitClassGrades,
}: WorkflowStatusTableProps) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold text-[var(--color-brand-navy)]">Avancement par classe</h2>
      <div
        className="overflow-x-auto rounded-lg border border-[var(--color-ruling)]"
        tabIndex={0}
        role="region"
        aria-label="Avancement par classe"
      >
        <table className="w-full text-sm text-left">
          <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
            <tr>
              <th
                scope="col"
                className="w-12 px-2 py-2.5 text-right font-normal border-r-2 border-[var(--color-accent)]/55"
              >
                N°
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Classe
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">
                Matières complètes
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">
                Notes saisies
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Statut
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-ruling)]">
            {workflowItems.map((wf, index) => {
              const color = getClassroomColor(wf.classroom)
              return (
                <tr key={`${wf.classroom}:${wf.sequence}`} className="hover:bg-[var(--color-bg)]">
                  <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                    {index + 1}
                  </td>
                  <th scope="row" className="px-4 py-2.5">
                    <ClassroomLabel name={wf.classroom_name} color={color} />
                  </th>
                  <td className="px-4 py-2.5 tabular-nums">
                    {wf.completed_subjects} / {wf.total_subjects}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">
                    {wf.entered_grades} / {wf.total_expected_grades}
                    <ProgressLine
                      value={
                        wf.total_expected_grades > 0
                          ? (wf.entered_grades / wf.total_expected_grades) * 100
                          : 0
                      }
                      color={color}
                      className="mt-1 min-w-28 max-w-36"
                    />
                  </td>
                  <td className="px-4 py-2.5">
                    <WorkflowStatusBadge status={wf.workflow_status} />
                    {wf.last_return_comment && wf.workflow_status === 'OPEN' && (
                      <p className="mt-1 min-w-40 text-xs text-[var(--color-warning)]">
                        Commentaire de renvoi : {wf.last_return_comment}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {canSubmitGrades && wf.workflow_status === 'OPEN' && !wf.is_year_archived ? (
                      <button
                        type="button"
                        className="text-action text-[var(--color-primary)] disabled:opacity-50"
                        disabled={submitWorkflow.isPending}
                        onClick={() =>
                          void handleSubmitClassGrades(wf.classroom, wf.classroom_name)
                        }
                      >
                        Soumettre pour validation
                      </button>
                    ) : (
                      <span className="text-[var(--color-text-muted)]">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
