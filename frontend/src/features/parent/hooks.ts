import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { queryKeys } from '../../api/queryKeys'
import * as parentApi from '../../api/resources/parent'
import type { ParentProfileUpdateInput } from '../../api/types/parent'
import { useAuth } from '../../auth'

export function useParentChildrenQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.parent.children(effectiveSchoolId),
    queryFn: () => parentApi.listParentChildren(),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useParentChildOverviewQuery(studentId: string | undefined, sequenceId?: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.parent.overview(effectiveSchoolId, studentId ?? '', sequenceId),
    queryFn: () => parentApi.getParentChildOverview(studentId!, sequenceId),
    enabled: Boolean(effectiveSchoolId && studentId),
  })
}

export function useParentChildResultsQuery(studentId: string | undefined, sequenceId?: string) {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.parent.results(effectiveSchoolId, studentId ?? '', sequenceId),
    queryFn: () => parentApi.getParentChildResults(studentId!, sequenceId),
    enabled: Boolean(effectiveSchoolId && studentId),
  })
}

export function useParentSchoolsQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.parent.schools(effectiveSchoolId),
    queryFn: () => parentApi.listParentSchools(),
    enabled: Boolean(effectiveSchoolId),
  })
}

/** Accepter relie l'école : enfants, notifications et profil changent ensemble. */
export function useAnswerSchoolRequestMutation() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  return useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) =>
      parentApi.answerParentSchoolRequest(id, accept),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.parent.all(effectiveSchoolId),
      }),
  })
}

/** `school` : ne garde que les notifications de cette école. */
export function useParentNotificationsQuery(school?: string) {
  const { effectiveSchoolId } = useAuth()
  const [isVisible, setIsVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden,
  )

  useEffect(() => {
    const handleVisibility = () => {
      setIsVisible(!document.hidden)
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [])

  return useQuery({
    queryKey: queryKeys.parent.notifications(effectiveSchoolId, school),
    queryFn: () => parentApi.listParentNotifications(school),
    placeholderData: keepPreviousData,
    enabled: Boolean(effectiveSchoolId),
    // Interrogation périodique toutes les 60 s, suspendue quand l'onglet est masqué
    refetchInterval: isVisible ? 60_000 : false,
  })
}

export function useParentNotificationMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: [...queryKeys.parent.all(effectiveSchoolId), 'notifications'],
    })
  }

  const markRead = useMutation({
    mutationFn: (id: string) => parentApi.markParentNotificationRead(id),
    onSuccess: invalidate,
  })

  const markAllRead = useMutation({
    mutationFn: (school?: string) => parentApi.markAllParentNotificationsRead(school),
    onSuccess: invalidate,
  })

  return { markRead, markAllRead }
}

export function useParentProfileQuery() {
  const { effectiveSchoolId } = useAuth()
  return useQuery({
    queryKey: queryKeys.parent.profile(effectiveSchoolId),
    queryFn: () => parentApi.getParentProfile(),
    enabled: Boolean(effectiveSchoolId),
  })
}

export function useUpdateParentProfileMutation() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useAuth()
  return useMutation({
    mutationFn: (payload: ParentProfileUpdateInput) => parentApi.updateParentProfile(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.parent.profile(effectiveSchoolId),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me() })
    },
  })
}
