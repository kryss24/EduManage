import type { UseMutationResult } from '@tanstack/react-query'
import type { GradeWorkflowDetailDto, GradeWorkflowTargetInput } from '../../api/types/grades'
import { CardHeader, CardTitle, Button } from '../../components/ui'
import type { PublishWorkflow } from './usePublishWorkflow'
import type { ReturnWorkflow } from './useReturnWorkflow'
import { WorkflowStatusBadge } from './WorkflowStatusBadge'

interface WorkflowDetailHeaderProps {
  detail: GradeWorkflowDetailDto
  validateWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowTargetInput,
    unknown
  >
  handleValidate: () => Promise<void>
  returning: ReturnWorkflow
  publishing: PublishWorkflow
}

export function WorkflowDetailHeader({
  detail,
  validateWorkflow,
  handleValidate,
  returning,
  publishing,
}: WorkflowDetailHeaderProps) {
  return (
    <CardHeader className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>
            Revue — {detail.summary.classroom_name} (Séquence {detail.summary.sequence_number})
          </CardTitle>
          <WorkflowStatusBadge status={detail.summary.workflow_status} />
        </div>
        <p className="text-xs text-[var(--color-text-muted)] mt-1">
          Année {detail.summary.academic_year_label} · Trimestre {detail.summary.trimester} · Vue de
          revue en lecture seule
        </p>
      </div>

      {!detail.summary.is_year_archived && (
        <div className="flex flex-wrap items-center gap-2">
          {detail.summary.workflow_status === 'SUBMITTED' && (
            <Button
              type="button"
              size="sm"
              isLoading={validateWorkflow.isPending}
              onClick={() => void handleValidate()}
            >
              Valider
            </Button>
          )}
          {(detail.summary.workflow_status === 'SUBMITTED' ||
            detail.summary.workflow_status === 'VALIDATED') && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                returning.setReturnError(null)
                returning.setReturnOpen(true)
              }}
            >
              Renvoyer avec commentaire
            </Button>
          )}
          {detail.summary.workflow_status === 'VALIDATED' && (
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => {
                publishing.setPublishError(null)
                publishing.setPublishConfirmed(false)
                publishing.setPublishOpen(true)
              }}
            >
              Publier les résultats
            </Button>
          )}
        </div>
      )}
    </CardHeader>
  )
}
