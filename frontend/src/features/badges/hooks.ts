import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import { getPupilCard, replacePupilCard } from '../../api/resources/badges'
import { useAuth } from '../../auth'

const useKey = () => [...queryKeys.attendance(useAuth().effectiveSchoolId), 'cards']

export function usePupilCardQuery(student: string | undefined) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, student],
    queryFn: () => getPupilCard(student!),
    enabled: Boolean(student),
  })
}

/** Carte remplacée ou imprimée : son état est relu. */
export function useCardsMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient()
  const queryKey = useKey()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })
}

export const useReplaceCard = () => useCardsMutation(replacePupilCard)
