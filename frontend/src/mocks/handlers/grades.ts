import { gradeGridHandlers } from './grades/grid'
import { gradeResultsHandlers } from './grades/results'
import { gradeWorkflowHandlers } from './grades/workflow'
import { gradeWorkflowDecisionHandlers } from './grades/workflowDecisions'

export const gradesHandlers = [
  ...gradeGridHandlers,
  ...gradeResultsHandlers,
  ...gradeWorkflowHandlers,
  ...gradeWorkflowDecisionHandlers,
]
