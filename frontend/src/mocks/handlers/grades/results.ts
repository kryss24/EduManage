import { gradeRecordHandlers } from './gradeRecords'
import { gradesSummaryHandlers } from './gradesSummary'

export const gradeResultsHandlers = [...gradeRecordHandlers, ...gradesSummaryHandlers]
