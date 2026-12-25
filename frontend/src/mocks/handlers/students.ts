import { studentRecordHandlers } from './students/records'
import { studentPhotoHandlers } from './students/photoHandlers'
import { guardianHandlers } from './students/guardians'

export const studentsHandlers = [
  ...studentRecordHandlers,
  ...studentPhotoHandlers,
  ...guardianHandlers,
]
