import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { getParentConsents, updateParentConsents } from '../../api/resources/legal'
import { useAuth } from '../../auth/AuthContext'

export function useParentConsentsQuery() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.parent.consents(user?.id),
    queryFn: getParentConsents,
    enabled: user?.role === 'PARENT',
  })
}

export function useUpdateConsentsMutation() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = queryKeys.parent.consents(user?.id)
  return useMutation({
    mutationFn: updateParentConsents,
    onSuccess: (consents) => queryClient.setQueryData(queryKey, consents),
    // Les conditions ont pu changer pendant la lecture : la bonne version est relue
    onError: () => queryClient.invalidateQueries({ queryKey }),
  })
}

export const photoTitle = (childrenCount: number) =>
  childrenCount > 1 ? 'Photo de vos enfants' : 'Photo de votre enfant'
