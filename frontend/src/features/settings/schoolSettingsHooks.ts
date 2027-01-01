import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { getSchoolSettings, updateSchoolSettings } from '../../api/resources/schoolSettings'
import { useAuth } from '../../auth/AuthContext'
import { PROVISIONAL_PASS_THRESHOLD } from '../../utils/gradeCalculations'

/** `childSchoolId` : école concernée, pour un parent qui en a plusieurs. */
export function useSchoolSettingsQuery(childSchoolId?: string) {
  const { effectiveSchoolId: ownSchoolId } = useAuth()
  const effectiveSchoolId = childSchoolId ?? ownSchoolId
  return useQuery({
    queryKey: queryKeys.schoolSettings(effectiveSchoolId),
    queryFn: () => getSchoolSettings(childSchoolId),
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

/** Vrai tant qu'on ne sait pas : le serveur, lui, vérifie toujours. */
export function useParentAccountsAllowed(): boolean {
  return useSchoolSettingsQuery().data?.parent_accounts_allowed ?? true
}

export function usePassThreshold(): number {
  return useSchoolSettingsQuery().data?.pass_threshold ?? PROVISIONAL_PASS_THRESHOLD
}
