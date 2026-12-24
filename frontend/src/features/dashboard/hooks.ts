import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as dashboardsApi from '../../api/resources/dashboards'
import { useAuth } from '../../auth'

// Synthèses calculées à partir des autres modules : toujours relues à l'ouverture de la page
export function useAdminDashboardQuery(academicYearId?: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.dashboards.admin(effectiveSchoolId, academicYearId),
    queryFn: () => dashboardsApi.getAdminDashboard(academicYearId),
    enabled: Boolean(effectiveSchoolId),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  })
}

export function useTeacherDashboardQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.dashboards.teacher(effectiveSchoolId),
    queryFn: dashboardsApi.getTeacherDashboard,
    enabled: Boolean(effectiveSchoolId),
    refetchOnMount: 'always',
  })
}
