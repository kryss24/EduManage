import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as api from '../../api/resources/honorRolls'
import type { HonorRollDto } from '../../api/types/honorRolls'
import { useAuth } from '../../auth'
import { triggerBlobDownload } from '../../utils/download'

const useKey = () => queryKeys.honorRolls(useAuth().effectiveSchoolId)

export function useHonorRollQuery(classroom: string, period?: string) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, classroom, period ?? 'latest'],
    queryFn: () => api.getHonorRoll(classroom, period),
    enabled: Boolean(classroom),
  })
}

export function useHonorRollMutations() {
  const queryClient = useQueryClient()
  const key = useKey()
  // La réponse est la liste à jour : elle remplace celle de l'écran, demandée avec ou sans période
  const onSuccess = (roll: HonorRollDto) => {
    queryClient.setQueriesData<HonorRollDto>({ queryKey: [...key, roll.classroom] }, (current) =>
      current?.period === roll.period ? roll : current,
    )
  }
  return {
    apply: useMutation({ mutationFn: api.applyHonorRoll, onSuccess }),
    remove: useMutation({ mutationFn: api.removeFromHonorRoll, onSuccess }),
    restore: useMutation({ mutationFn: api.restoreToHonorRoll, onSuccess }),
    print: useMutation({
      mutationFn: api.printHonorRolls,
      onSuccess: ({ blob, filename }) => triggerBlobDownload(blob, filename),
    }),
  }
}

export function useHonorRollSettingsQuery() {
  const key = useKey()
  return useQuery({ queryKey: [...key, 'settings'], queryFn: api.getHonorRollSettings })
}

export function useSaveHonorRollSettings() {
  const queryClient = useQueryClient()
  const queryKey = useKey()
  return useMutation({
    mutationFn: api.updateHonorRollSettings,
    onSuccess: (saved) => {
      queryClient.setQueryData([...queryKey, 'settings'], saved)
      return queryClient.invalidateQueries({ queryKey })
    },
  })
}
