import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as reportsApi from '../../api/resources/reports'
import { useAuth } from '../../auth'

export function useRecoveryReportQuery(academicYearId?: string, enabled = true) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.reports.recovery(effectiveSchoolId, academicYearId),
    queryFn: () => reportsApi.getRecoveryReport(academicYearId),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useUnpaidReportQuery(
  params: reportsApi.UnpaidReportParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.reports.unpaid(effectiveSchoolId, { ...params }),
    queryFn: () => reportsApi.listUnpaidReport(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}
