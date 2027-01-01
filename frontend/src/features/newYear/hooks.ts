import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as api from '../../api/resources/yearPlans'
import type { PlanAnswers, PupilDecisionInput } from '../../api/types/yearPlans'
import { useAuth } from '../../auth'

export function useYearPlansQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: [...queryKeys.yearPlans(effectiveSchoolId), 'list'],
    queryFn: api.listYearPlans,
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useYearPlanQuery(plan: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: [...queryKeys.yearPlans(effectiveSchoolId), plan],
    queryFn: () => api.getYearPlan(plan),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function usePlanPupilsQuery(plan: string, classroom?: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: [...queryKeys.yearPlans(effectiveSchoolId), plan, 'pupils', classroom ?? 'first'],
    queryFn: () => api.listPlanPupils(plan, classroom),
    placeholderData: keepPreviousData,
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useVacantPostsQuery(year?: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: [...queryKeys.yearPlans(effectiveSchoolId), 'vacant', year ?? 'all'],
    queryFn: () => api.listVacantPosts(year),
    enabled: Boolean(effectiveSchoolId),
  })
}

/** Les décisions, le résumé et la liste des années dépendent les uns des autres. */
export function usePlanMutations(plan: string) {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  const onSettled = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.yearPlans(effectiveSchoolId) })
  return {
    save: useMutation({
      mutationFn: (input: { step?: number; answers: Partial<PlanAnswers> }) =>
        api.saveYearPlan(plan, input),
      onSuccess: (saved) =>
        queryClient.setQueryData([...queryKeys.yearPlans(effectiveSchoolId), plan], saved),
      onSettled,
    }),
    decide: useMutation({
      mutationFn: ({ student, ...input }: PupilDecisionInput & { student: string }) =>
        api.decidePupil(plan, student, input),
      onSettled,
    }),
    reset: useMutation({
      mutationFn: (student: string) => api.resetPupil(plan, student),
      onSettled,
    }),
  }
}

/** Crée une année ou des inscriptions : toute l'école est relue. */
export function useSchoolMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  return useMutation({
    mutationFn,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['school', effectiveSchoolId ?? 'no-school'] }),
  })
}
