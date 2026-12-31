import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isRefused } from '../../api/client'
import { queryKeys } from '../../api/queryKeys'
import * as api from '../../api/resources/checkIns'
import { useAuth } from '../../auth'
import { loadWeek } from '../offline/week'
import { keepArrival } from './offlineArrival'

// Sous les présences : un appel terminé change aussi ce que montre le pointage
const useKey = () => [...queryKeys.attendance(useAuth().effectiveSchoolId), 'check-ins']

/** Relu chaque minute : le pointage s'ouvre et se ferme avec l'heure. */
export function useMyCheckInQuery() {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'mine'],
    queryFn: api.getMyCheckIn,
    refetchInterval: 60_000,
  })
}

export function useCheckInMutation() {
  const queryClient = useQueryClient()
  const { user, effectiveSchoolId } = useAuth()
  const key = useKey()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (code: string) => {
      try {
        return await api.checkIn({ code })
      } catch (error) {
        if (isRefused(error)) throw error
        const kept = await loadWeek(user!.id, effectiveSchoolId!).catch(() => null)
        if (!kept) throw error
        await keepArrival(kept, code)
        return null
      }
    },
    onSuccess: (saved) => {
      // Gardée dans le téléphone : le serveur n'a encore rien à dire
      if (!saved) return
      queryClient.setQueryData([...key, 'mine'], saved)
      void queryClient.invalidateQueries({ queryKey: queryKeys.attendance(effectiveSchoolId) })
    },
  })
}

export function useArrivalsQuery(date: string) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'arrivals', date],
    queryFn: () => api.listArrivals(date),
  })
}

export function useTeacherArrivalsQuery(teacher: string) {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'teacher', teacher],
    queryFn: () => api.getTeacherArrivals(teacher),
  })
}

export function useRoomCodesQuery() {
  const key = useKey()
  return useQuery({
    queryKey: [...key, 'room-codes'],
    queryFn: async () => (await api.listRoomCodes()).results,
  })
}

/** Arrivée notée, téléphone délié ou QR renouvelé : tout le pointage est relu. */
export function useCheckInsMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient()
  const queryKey = useKey()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  })
}
