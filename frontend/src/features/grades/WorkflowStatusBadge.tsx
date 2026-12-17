import type { GradeWorkflowStatus } from '../../api/types/grades'
import { Badge } from '../../components/ui'
import { GRADE_WORKFLOW_LABELS } from '../../utils/gradeCalculations'

const WORKFLOW_VARIANT: Record<
  GradeWorkflowStatus,
  'neutral' | 'info' | 'warning' | 'success'
> = {
  OPEN: 'neutral',
  SUBMITTED: 'warning',
  VALIDATED: 'info',
  PUBLISHED: 'success',
}

export function WorkflowStatusBadge({ status }: { status: GradeWorkflowStatus }) {
  return <Badge variant={WORKFLOW_VARIANT[status]}>{GRADE_WORKFLOW_LABELS[status]}</Badge>
}
