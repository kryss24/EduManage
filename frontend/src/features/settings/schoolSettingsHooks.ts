import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { getSchoolSettings, updateSchoolSettings } from '../../api/resources/schoolSettings'
import { useAuth } from '../../auth/AuthContext'
import { PROVISIONAL_PASS_THRESHOLD } from '../../utils/gradeCalculations'

export function useSchoolSettingsQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.schoolSettings(effectiveSchoolId),
    queryFn: getSchoolSettings,
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useUpdateSchoolSettingsMutation() {
  const { effectiveSchoolId } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateSchoolSettings,
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.schoolSettings(effectiveSchoolId), saved)
      // Moyennes, retards et reçus dépendent des réglages
      return queryClient.invalidateQueries({ queryKey: ['school', effectiveSchoolId] })
    },
  })
}

export function usePassThreshold(): number {
  return useSchoolSettingsQuery().data?.pass_threshold ?? PROVISIONAL_PASS_THRESHOLD
}
