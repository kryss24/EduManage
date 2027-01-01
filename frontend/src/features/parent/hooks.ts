import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { queryKeys } from '../../api/queryKeys'
import * as parentApi from '../../api/resources/parent'
import { getChildAttendance, sendAbsenceReason } from '../../api/resources/attendance'
import { getChildWeek } from '../../api/resources/timetable'
import type {
  ParentNotificationsResponseDto,
  ParentProfileUpdateInput,
} from '../../api/types/parent'
import { useAuth } from '../../auth'
import { mondayOf } from '../../utils/week'

/** Un parent peut n'avoir aucune école ouverte : ses demandes en attente restent lisibles. */
function useParentAccount() {
  const { user, effectiveSchoolId } = useAuth()
  return { effectiveSchoolId, isParent: user?.role === 'PARENT' || Boolean(effectiveSchoolId) }
}

export function useParentChildrenQuery() {
  const { effectiveSchoolId, isParent } = useParentAccount()
  return useQuery({
    queryKey: queryKeys.parent.children(effectiveSchoolId),
    queryFn: () => parentApi.listParentChildren(),
    enabled: isParent,
  })
}

export function useParentChildOverviewQuery(studentId: string | undefined, sequenceId?: string) {
  const { effectiveSchoolId, isParent } = useParentAccount()
  return useQuery({
    queryKey: queryKeys.parent.overview(effectiveSchoolId, studentId ?? '', sequenceId),
    queryFn: () => parentApi.getParentChildOverview(studentId!, sequenceId),
    enabled: isParent && Boolean(studentId),
  })
}

/** Sans année : celle en cours. */
export function useParentChildResultsQuery(
  studentId: string | undefined,
  choice: { sequence?: string; year?: string } = {},
) {
  const { effectiveSchoolId, isParent } = useParentAccount()
  return useQuery({
    queryKey: [
      ...queryKeys.parent.results(effectiveSchoolId, studentId ?? '', choice.sequence),
      choice.year ?? 'current',
    ],
    queryFn: () => parentApi.getParentChildResults(studentId!, choice),
    enabled: isParent && Boolean(studentId),
  })
}

export function useChildWeekQuery(studentId: string, date: string) {
  const { effectiveSchoolId, isParent } = useParentAccount()
  const monday = mondayOf(date)
  return useQuery({
    queryKey: [...queryKeys.parent.all(effectiveSchoolId), 'timetable', studentId, monday],
    queryFn: () => getChildWeek(studentId, monday),
    placeholderData: keepPreviousData,
    enabled: isParent,
  })
}

export function useChildAttendanceQuery(studentId: string) {
  const { effectiveSchoolId, isParent } = useParentAccount()
  return useQuery({
    queryKey: [...queryKeys.parent.all(effectiveSchoolId), 'attendance', studentId],
    queryFn: () => getChildAttendance(studentId),
    enabled: isParent,
  })
}

export function useSendAbsenceReasonMutation() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useParentAccount()
  return useMutation({
    mutationFn: sendAbsenceReason,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: [...queryKeys.parent.all(effectiveSchoolId), 'attendance'],
      }),
  })
}

export function useParentSchoolsQuery() {
  const { effectiveSchoolId, isParent } = useParentAccount()
  return useQuery({
    queryKey: queryKeys.parent.schools(effectiveSchoolId),
    queryFn: () => parentApi.listParentSchools(),
    enabled: isParent,
  })
}

/** Accepter relie l'école : enfants, notifications et profil changent ensemble. */
export function useAnswerSchoolRequestMutation() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useParentAccount()
  return useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) =>
      parentApi.answerParentSchoolRequest(id, accept),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.parent.all(effectiveSchoolId),
      }),
  })
}

/**
 * Demande le nombre de notifications non lues toutes les 60 s, sauf onglet masqué.
 * La liste, plus lourde, n'est relue que si ce nombre a changé.
 */
export function useNotificationPolling() {
  const { effectiveSchoolId, isParent } = useParentAccount()
  const queryClient = useQueryClient()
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

  const count = useQuery({
    queryKey: [...queryKeys.parent.all(effectiveSchoolId), 'unread-count'],
    queryFn: parentApi.getUnreadNotificationCount,
    enabled: isParent,
    refetchInterval: isVisible ? 60_000 : false,
  }).data?.unread_count

  useEffect(() => {
    const listKey = [...queryKeys.parent.all(effectiveSchoolId), 'notifications']
    const lists = queryClient.getQueriesData<ParentNotificationsResponseDto>({ queryKey: listKey })
    if (lists.some(([, list]) => list && list.unread_count !== count) && count !== undefined) {
      void queryClient.invalidateQueries({ queryKey: listKey })
    }
  }, [count, effectiveSchoolId, queryClient])
}

/** `school` : ne garde que les notifications de cette école. */
export function useParentNotificationsQuery(school?: string) {
  const { effectiveSchoolId, isParent } = useParentAccount()
  return useQuery({
    queryKey: queryKeys.parent.notifications(effectiveSchoolId, school),
    queryFn: () => parentApi.listParentNotifications(school),
    placeholderData: keepPreviousData,
    enabled: isParent,
  })
}

export function useParentNotificationMutations() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useParentAccount()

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
  const { effectiveSchoolId, isParent } = useParentAccount()
  return useQuery({
    queryKey: queryKeys.parent.profile(effectiveSchoolId),
    queryFn: () => parentApi.getParentProfile(),
    enabled: isParent,
  })
}

export function useUpdateParentProfileMutation() {
  const queryClient = useQueryClient()
  const { effectiveSchoolId } = useParentAccount()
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
