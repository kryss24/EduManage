import { platformDashboardHandlers } from './dashboards/platform'
import { adminDashboardHandlers } from './dashboards/admin'
import { teacherDashboardHandlers } from './dashboards/teacher'

export const dashboardsHandlers = [...platformDashboardHandlers, ...adminDashboardHandlers, ...teacherDashboardHandlers]
