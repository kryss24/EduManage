import { academicsHandlers } from './academics'
import { authHandlers } from './auth'
import { schoolsUsersHandlers } from './schoolsUsers'
import { studentsHandlers } from './students'
import { teachersSubjectsHandlers } from './teachersSubjects'

export const handlers = [
  ...authHandlers,
  ...academicsHandlers,
  ...schoolsUsersHandlers,
  ...studentsHandlers,
  ...teachersSubjectsHandlers,
]
