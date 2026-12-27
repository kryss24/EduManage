import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { queryKeys } from '../../api/queryKeys'
import { answerParentSchoolRequest } from '../../api/resources/parent'
import { answerPostRequest, getSpaces } from '../../api/resources/spaces'
import { answerTeacherSchoolRequest } from '../../api/resources/teacherSchools'
import type { SpaceRequestDto } from '../../api/types/spaces'
import { useAuth } from '../../auth/AuthContext'
import { getDefaultHomeRoute } from '../../config/navigation'
import type { OpenedSpace } from '../../types/auth'
import { loadLastPost, loadLastSpace } from '../offline/db'

export const CHOOSE_POST_PATH = '/choose-post'

/** Espace parent et postes du compte. Rien n'est demandé pour qui n'a rien à choisir. */
export function useSpacesQuery() {
  const { user, hasSpaceChoice } = useAuth()
  return useQuery({
    queryKey: queryKeys.spaces(user?.id),
    queryFn: getSpaces,
    enabled: hasSpaceChoice,
  })
}

/** Ouvrir un autre poste quitte la page : elle appartient au poste précédent. */
export function useOpenSpaceMutation() {
  const { openSpace } = useAuth()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async ({ to, ...wanted }: OpenedSpace & { to?: string }) => {
      await openSpace(wanted)
      void navigate(to ?? getDefaultHomeRoute(wanted.space))
    },
  })
}

/** Retour au travail : le dernier poste ouvert ici, le seul poste, ou le choix. */
export function useBackToWork() {
  const { user, posts, openSpace } = useAuth()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async () => {
      const last = user ? await loadLastPost(user.id).catch(() => null) : null
      const post =
        posts.find((p) => p.role === last?.space && p.school.id === last.school?.id) ??
        (posts.length === 1 ? posts[0] : undefined)
      if (post) await openSpace({ space: post.role, school: post.school })
      void navigate(post ? getDefaultHomeRoute(post.role) : CHOOSE_POST_PATH)
    },
  })
}

const ANSWERS = {
  PARENT: answerParentSchoolRequest,
  TEACHER: answerTeacherSchoolRequest,
  CASHIER: answerPostRequest,
  SCHOOL_ADMIN: answerPostRequest,
}

/** Accepter peut ouvrir un autre rôle : la session est relue avant l'affichage. */
export function useAnswerRequestMutation() {
  const { refreshSession } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ request, accept }: { request: SpaceRequestDto; accept: boolean }) =>
      ANSWERS[request.role](request.id, accept),
    onSettled: async () => {
      await refreshSession()
      await queryClient.invalidateQueries()
    },
  })
}

export function useLastSpace(): OpenedSpace | null {
  const owner = useAuth().user?.id
  const [last, setLast] = useState<OpenedSpace | null>(null)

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
