import type { GradeWorkflowHistoryAction } from '../../api/types/grades'

export const HISTORY_ACTION_LABELS: Record<GradeWorkflowHistoryAction, string> = {
  SUBMITTED: 'Soumission pour validation',
  VALIDATED: 'Validation des notes',
  RETURNED: 'Renvoi pour correction',
  PUBLISHED: 'Publication définitive',
}
