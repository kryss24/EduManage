import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as api from '../../api/resources/payroll'
import { useAuth } from '../../auth'

function usePayrollQuery<Data>(
  part: string,
  params: Record<string, string>,
  queryFn: () => Promise<Data>,
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.salaries.payroll(effectiveSchoolId, part, params),
    queryFn,
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export const useMonthHoursQuery = (month: string) =>
  usePayrollQuery('hours', { month }, () => api.listMonthHours(month))

export const useTeacherHoursQuery = (teacher: string, month: string) =>
  usePayrollQuery('teacher', { teacher, month }, () => api.getTeacherHours(teacher, month))

export const usePermanentsQuery = (month: string) =>
  usePayrollQuery('permanents', { month }, () => api.listPermanents(month))

export const usePayslipQuery = (teacher: string, month: string, enabled: boolean) =>
  usePayrollQuery('payslip', { teacher, month }, () => api.getPayslip(teacher, month), enabled)

export function useOwnHoursQuery(month: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.salaries.payroll(effectiveSchoolId, 'own', { month }),
    queryFn: () => api.getOwnHours(month),
    enabled: Boolean(effectiveSchoolId),
    placeholderData: keepPreviousData,
  })
}

/** Heures, retenues et montants à payer dépendent les uns des autres : tout est relu. */
export function usePayrollMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  return useMutation({
    mutationFn,
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: ['school', effectiveSchoolId ?? 'no-school', 'salaries'],
      }),
  })
}
