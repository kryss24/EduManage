import type { GradeWorkflowStatus } from '../../api/types/grades'
import { StatusText } from '../../components/ui'
import { GRADE_WORKFLOW_LABELS } from '../../utils/gradeCalculations'

const WORKFLOW_VARIANT: Record<
  GradeWorkflowStatus,
  'neutral' | 'info' | 'warning' | 'success'
> = {
  OPEN: 'warning',
  SUBMITTED: 'info',
  VALIDATED: 'success',
  PUBLISHED: 'neutral',
}

export function WorkflowStatusBadge({ status }: { status: GradeWorkflowStatus }) {
  return <StatusText tone={WORKFLOW_VARIANT[status]}>{GRADE_WORKFLOW_LABELS[status]}</StatusText>
}
