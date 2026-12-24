import { subjectStatusHandlers } from './subjectStatuses'
import { gradeGridReadHandlers } from './gridRead'
import { gradeGridSaveHandlers } from './gridSave'

export const gradeGridHandlers = [
  ...subjectStatusHandlers,
  ...gradeGridReadHandlers,
  ...gradeGridSaveHandlers,
]
