import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { queryKeys } from '../../api/queryKeys'
import { answerParentSchoolRequest } from '../../api/resources/parent'
import { getSpaces } from '../../api/resources/spaces'
import { answerTeacherSchoolRequest } from '../../api/resources/teacherSchools'
import type { SpaceRequestDto } from '../../api/types/spaces'
import { useAuth } from '../../auth/AuthContext'
import type { SpaceRole } from '../../types/auth'
import { loadLastSpace } from '../offline/db'

/** Les deux espaces du compte. Rien n'est demandé pour qui n'a qu'un espace. */
export function useSpacesQuery() {
  const { user, spaces, pendingSpaces } = useAuth()
  return useQuery({
    queryKey: queryKeys.spaces(user?.id),
    queryFn: getSpaces,
    enabled: spaces.length + pendingSpaces.length > 1,
  })
}

export function useOpenSpaceMutation() {
  const { openSpace } = useAuth()
  return useMutation({ mutationFn: (space: SpaceRole) => openSpace(space) })
}

/** Accepter peut ouvrir un second espace : la session est relue avant l'affichage. */
export function useAnswerRequestMutation() {
  const { refreshSession } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ request, accept }: { request: SpaceRequestDto; accept: boolean }) =>
      request.role === 'TEACHER'
        ? answerTeacherSchoolRequest(request.id, accept)
        : answerParentSchoolRequest(request.id, accept),
    onSettled: async () => {
      await refreshSession()
      await queryClient.invalidateQueries()
    },
  })
}

export function useLastSpace(): SpaceRole | null {
  const owner = useAuth().user?.id
  const [last, setLast] = useState<SpaceRole | null>(null)

  useEffect(() => {
    if (!owner) return
    let active = true
    loadLastSpace(owner).then(
      (space) => {
        if (active) setLast(space)
      },
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [owner])

  return last
}
