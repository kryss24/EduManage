import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as api from '../../api/resources/timetable'
import type { TimetableScope } from '../../api/types/timetable'
import { useAuth } from '../../auth'
import { mondayOf } from '../../utils/week'

const useKey = () => queryKeys.timetable(useAuth().effectiveSchoolId)

export function useScheduleSettingsQuery() {
  const key = useKey()
  return useQuery({ queryKey: [...key, 'settings'], queryFn: api.getScheduleSettings })
}

/** Sans vue choisie, rien n'est demandé. */
export function useEntriesQuery(scope: TimetableScope | null) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'entries', scope?.kind, scope?.id],
    queryFn: () => api.listEntries(scope!),
    enabled: Boolean(scope?.id),
  })
}

export function useWeekQuery(scope: TimetableScope, date: string) {
  const key = useKey()
  const monday = mondayOf(date)
  return useQuery({
    queryKey: [...key, 'week', scope.kind, scope.id, monday],
    queryFn: () => api.getWeek(scope, monday),
    enabled: Boolean(scope.id),
  })
}

export function useMyWeekQuery(date: string) {
  const key = useKey()
  const monday = mondayOf(date)
  return useQuery({
    queryKey: [...key, 'mine', monday],
    queryFn: () => api.getMyWeek(monday),
    placeholderData: keepPreviousData,
  })
}

/** Un cours change plusieurs vues à la fois : toutes sont relues. */
export function useTimetableMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient()
  const queryKey = useKey()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })
}
