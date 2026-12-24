import { studentReadHandlers } from './recordReads'
import { studentChangeHandlers } from './recordChanges'

export const studentRecordHandlers = [...studentReadHandlers, ...studentChangeHandlers]
