import { academicsHandlers } from './academics'
import { alertsHandlers } from './alerts'
import { attendanceHandlers } from './attendance'
import { attendanceReasonsHandlers } from './attendanceReasons'
import { badgesHandlers } from './badges'
import { checkInsHandlers } from './checkIns'
import { checksHandlers } from './checks'
import { authHandlers } from './auth'
import { balanceHandlers } from './balance'
import { dashboardsHandlers } from './dashboards'
import { documentsHandlers } from './documents'
import { feesHandlers } from './fees'
import { gradesHandlers } from './grades'
import { legalHandlers } from './legal'
import { licencesHandlers } from './licences'
import { ownSalariesHandlers } from './ownSalaries'
import { parentHandlers } from './parent'
import { paymentHandlers } from './payments'
import { payrollHandlers } from './payroll'
import { reportsHandlers } from './reports'
import { salariesHandlers } from './salaries'
import { documentTemplatesHandlers } from './documentTemplates'
import { honorRollHandlers } from './honorRolls'
import { schoolImagesHandlers } from './schoolImages'
import { schoolNoticesHandlers } from './schoolNotices'
import { spaceHandlers } from './spaces'
import { supportHandlers } from './support'
import { schoolSettingsHandlers } from './schoolSettings'
import { schoolsUsersHandlers } from './schoolsUsers'
import { studentsHandlers } from './students'
import { teacherSchoolHandlers } from './teacherSchools'
import { yearPlanHandlers } from './yearPlans'
import { timetableHandlers } from './timetable'
import { timetableChangeHandlers } from './timetableChanges'
import { timetableSettingsHandlers } from './timetableSettings'
import { teachersSubjectsHandlers } from './teachersSubjects'

export const handlers = [
  ...authHandlers,
  ...spaceHandlers,
  ...academicsHandlers,
  ...yearPlanHandlers,
  ...schoolSettingsHandlers,
  ...documentTemplatesHandlers,
  ...honorRollHandlers,
  ...attendanceHandlers,
  ...badgesHandlers,
  ...alertsHandlers,
  ...checksHandlers,
  ...attendanceReasonsHandlers,
  ...checkInsHandlers,
  ...timetableHandlers,
  ...timetableChangeHandlers,
  ...timetableSettingsHandlers,
  ...schoolImagesHandlers,
  ...schoolNoticesHandlers,
  ...supportHandlers,
  ...schoolsUsersHandlers,
  ...studentsHandlers,
  ...ownSalariesHandlers,
  ...payrollHandlers,
  ...teachersSubjectsHandlers,
  ...teacherSchoolHandlers,
  ...feesHandlers,
  ...gradesHandlers,
  ...paymentHandlers,
  ...documentsHandlers,
  ...salariesHandlers,
  ...reportsHandlers,
  ...balanceHandlers,
  ...parentHandlers,
  ...legalHandlers,
  ...licencesHandlers,
  ...dashboardsHandlers,
]
