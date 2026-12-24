import { teacherReadHandlers } from './teacherReads'
import { teacherChangeHandlers } from './teacherChanges'

export const teacherHandlers = [...teacherReadHandlers, ...teacherChangeHandlers]
