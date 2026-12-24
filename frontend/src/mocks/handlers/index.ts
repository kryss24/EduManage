import { academicsHandlers } from './academics'
import { authHandlers } from './auth'
import { dashboardsHandlers } from './dashboards'
import { documentsHandlers } from './documents'
import { feesHandlers } from './fees'
import { gradesHandlers } from './grades'
import { parentHandlers } from './parent'
import { paymentHandlers } from './payments'
import { reportsHandlers } from './reports'
import { salariesHandlers } from './salaries'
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
  ...documentsHandlers,
  ...salariesHandlers,
  ...reportsHandlers,
  ...parentHandlers,
  ...dashboardsHandlers,
]
