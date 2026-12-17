import { academicsHandlers } from './academics'
import { authHandlers } from './auth'
import { feesHandlers } from './fees'
import { gradesHandlers } from './grades'
import { paymentHandlers } from './payments'
import { schoolsUsersHandlers } from './schoolsUsers'
import { studentsHandlers } from './students'
import { teachersSubjectsHandlers } from './teachersSubjects'

export const handlers = [
  ...authHandlers,
  ...academicsHandlers,
  ...schoolsUsersHandlers,
  ...studentsHandlers,
  ...teachersSubjectsHandlers,
  ...feesHandlers,
  ...gradesHandlers,
  ...paymentHandlers,
]
