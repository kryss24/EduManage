import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as feesApi from '../../api/resources/fees'
import type {
  FeeConfigCreateInput,
  FeeConfigUpsertInput,
  FeeCopyInput,
} from '../../api/types/fees'
import { useAuth } from '../../auth'

export function useFeesOverviewQuery(yearId?: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.fees.overview(effectiveSchoolId, yearId),
    queryFn: () => feesApi.getFeesOverview(yearId),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useFeeMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: ['school', effectiveSchoolId ?? 'no-school', 'fees'],
    })

  return {
    upsertConfig: useMutation({
      mutationFn: ({
        classroomId,
        payload,
      }: {
        classroomId: string
        payload: FeeConfigUpsertInput
      }) => feesApi.upsertClassroomFeeConfig(classroomId, payload),
      onSuccess: invalidate,
    }),
    createConfig: useMutation({
      mutationFn: (payload: FeeConfigCreateInput) => feesApi.createFeeConfig(payload),
      onSuccess: invalidate,
    }),
    copyConfigs: useMutation({
      mutationFn: (payload: FeeCopyInput) => feesApi.copyFeeConfigs(payload),
      onSuccess: invalidate,
    }),
    deleteConfig: useMutation({
      mutationFn: (configId: string) => feesApi.deleteFeeConfig(configId),
      onSuccess: invalidate,
    }),
  }
}
