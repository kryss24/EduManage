import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { queryKeys } from '../../api/queryKeys'
import { getOfflineWeek } from '../../api/resources/badges'
import { hasFeatureAccess, useAuth } from '../../auth'
import { useIsOnline } from './useOfflineGrids'
import { keepWeek } from './week'

const EVERY_MS = 30 * 60_000

/** Garde les classes de l'enseignant dans le téléphone tant qu'il a du réseau. */
export function KeepOfflineWeek() {
  const { user, school, permissions, spaces, posts, effectiveSchoolId, reauthRequired } = useAuth()
  const isOnline = useIsOnline()
  const isTeacher = user?.role === 'TEACHER' && hasFeatureAccess(permissions, 'attendance', 'E')
  const { data } = useQuery({
    queryKey: [...queryKeys.attendance(effectiveSchoolId), 'offline-week'],
    queryFn: getOfflineWeek,
    enabled: Boolean(isTeacher && effectiveSchoolId && isOnline && !reauthRequired),
    refetchInterval: EVERY_MS,
  })

  useEffect(() => {
    if (!data || !user || !permissions) return
    // Stockage refusé (navigation privée) : l'appel marche encore, avec du réseau
    keepWeek(data, { user, school, permissions, spaces, posts }).catch(() => undefined)
  }, [data, user, school, permissions, spaces, posts])

  return null
}
