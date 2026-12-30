import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../api/queryKeys'
import * as api from '../../api/resources/attendance'
import type { RollCallTarget } from '../../api/types/attendance'
import { useAuth } from '../../auth'

const useKey = () => queryKeys.attendance(useAuth().effectiveSchoolId)

export function useRollCallsQuery(date: string) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'roll-calls', date],
    queryFn: () => api.listRollCalls(date),
  })
}

export function useRollCallSheetQuery(target: RollCallTarget) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'sheet', target],
    queryFn: () => api.getRollCallSheet(target),
    enabled: Boolean(target.classroom && target.date && target.start_time),
  })
}

export function useAbsencesQuery(filters: { date?: string; classroom?: string; student?: string }) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'absences', filters],
    queryFn: () => api.listAbsences(filters),
  })
}

export function useJustificationsQuery() {
  const key = useKey()
  return useQuery({ queryKey: [...key, 'justifications'], queryFn: api.listJustifications })
}

/** Appels, absences et motifs dépendent les uns des autres : tout est relu. */
export function useAttendanceMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient()
  const queryKey = useKey()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })
}
