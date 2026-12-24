import { adminDashboardHandlers } from './dashboards/admin'
import { teacherDashboardHandlers } from './dashboards/teacher'

export const dashboardsHandlers = [...adminDashboardHandlers, ...teacherDashboardHandlers]
