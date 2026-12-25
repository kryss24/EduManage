import { yearHandlers } from './academics/years'
import { sequenceHandlers } from './academics/sequences'
import { levelHandlers } from './academics/levels'
import { classroomHandlers } from './academics/classrooms'

export const academicsHandlers = [
  ...yearHandlers,
  ...sequenceHandlers,
  ...levelHandlers,
  ...classroomHandlers,
]
