import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as salariesApi from '../../api/resources/salaries'
import type { PaySalaryInput } from '../../api/types/salaries'
import { useAuth } from '../../auth'

export function useTeacherSalariesQuery(
  params: salariesApi.ListTeacherSalariesParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.salaries.teachers(effectiveSchoolId, { ...params }),
    queryFn: () => salariesApi.listTeacherSalaries(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

export function useSalaryPaymentsQuery(
  params: salariesApi.ListSalaryPaymentsParams = {},
  enabled = true,
) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.salaries.payments(effectiveSchoolId, { ...params }),
    queryFn: () => salariesApi.listSalaryPayments(params),
    enabled: Boolean(effectiveSchoolId) && enabled,
  })
}

function useRefreshSalaries() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  return () => {
    const scope = effectiveSchoolId ?? 'no-school'
    void queryClient.invalidateQueries({ queryKey: ['school', scope, 'salaries'] })
    void queryClient.invalidateQueries({ queryKey: ['school', scope, 'payments'] })
  }
}

export function useCancelSalaryMutation() {
  const onSuccess = useRefreshSalaries()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      salariesApi.cancelSalaryPayment(id, reason),
    onSuccess,
  })
}

export function usePaySalaryMutation() {
  const onSuccess = useRefreshSalaries()

  return useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: PaySalaryInput
      idempotencyKey: string
    }) => salariesApi.payTeacherSalary(payload, idempotencyKey),
    onSuccess,
  })
}

export function useOwnSalariesQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.salaries.own(effectiveSchoolId),
    queryFn: salariesApi.listOwnSalaries,
    enabled: Boolean(effectiveSchoolId),
  })
}
