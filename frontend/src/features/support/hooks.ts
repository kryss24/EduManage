import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as supportApi from '../../api/resources/support'
import type { SupportSide } from '../../api/resources/support'
import type {
  SupportCreateInput,
  SupportListParams,
  SupportMessageInput,
  SupportThreadDto,
} from '../../api/types/support'
import { useAuth } from '../../auth'

export function useSupportRequestsQuery(side: SupportSide, params: SupportListParams = {}) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.support.list(effectiveSchoolId, side, { ...params }),
    queryFn: () => supportApi.listSupportRequests(side, params),
    enabled: Boolean(effectiveSchoolId),
    placeholderData: keepPreviousData,
  })
}

export function useSupportThreadQuery(side: SupportSide, id: string | null) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.support.thread(effectiveSchoolId, side, id ?? ''),
    queryFn: () => supportApi.getSupportThread(side, id!),
    enabled: Boolean(effectiveSchoolId && id),
    // L'autre partie peut répondre pendant que la page est ouverte
    refetchInterval: 60_000,
  })
}

export function useSupportMutations(side: SupportSide) {
  const { effectiveSchoolId } = useAuth()
  const queryClient = useQueryClient()
  const onSuccess = (thread: SupportThreadDto) =>
    queryClient.setQueryData(queryKeys.support.thread(effectiveSchoolId, side, thread.id), thread)
  // Même après un échec : l'autre partie a pu écrire ou clore entre-temps
  const onSettled = () => {
    // Sans attendre la relecture : le bouton est rendu tout de suite
    void queryClient.invalidateQueries({ queryKey: queryKeys.support.all(effectiveSchoolId, side) })
  }
  return {
    create: useMutation({
      mutationFn: (payload: SupportCreateInput) => supportApi.createSupportRequest(payload),
      onSuccess,
      onSettled,
    }),
    send: useMutation({
      mutationFn: ({ id, payload }: { id: string; payload: SupportMessageInput }) =>
        supportApi.sendSupportMessage(side, id, payload),
      onSuccess,
      onSettled,
    }),
    resolve: useMutation({
      mutationFn: (id: string) => supportApi.resolveSupportRequest(side, id),
      onSuccess,
      onSettled,
    }),
  }
}
