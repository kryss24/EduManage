import { teacherHandlers } from './teachersSubjects/teachers'
import { classroomTeacherHandlers } from './teachersSubjects/assignments'
import { subjectReadCreateHandlers } from './teachersSubjects/subjects'
import { subjectChangeHandlers } from './teachersSubjects/subjectChanges'

export const teachersSubjectsHandlers = [
  ...teacherHandlers,
  ...classroomTeacherHandlers,
  ...subjectReadCreateHandlers,
  ...subjectChangeHandlers,
]
