import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { listGrids } from './db'
import { syncPending } from './sync'
import { useIsOnline, useOfflineGrids } from './useOfflineGrids'

const CHECK_EVERY_MS = 15_000

/** Envoie les notes en attente au retour du réseau, puis à intervalles espacés. */
export function OfflineSync() {
  const { user, reauthRequired } = useAuth()
  const queryClient = useQueryClient()
  const isOnline = useIsOnline()
  const hasGrids = useOfflineGrids().length > 0
  const owner = user?.id

  useEffect(() => {
    if (!owner || !hasGrids) return
    const check = async (force: boolean) => {
      // Efface aussi les grilles expirées
      const before = await listGrids(owner)
      if (reauthRequired || !before.some((g) => Object.keys(g.edits).length > 0)) return
      if (await syncPending(owner, { force })) {
        await queryClient.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey.includes('grades') || queryKey.includes('dashboards'),
        })
      }
    }
    if (isOnline) void check(true)
    const timer = window.setInterval(() => void check(false), CHECK_EVERY_MS)
    return () => window.clearInterval(timer)
  }, [owner, hasGrids, isOnline, reauthRequired, queryClient])

  return null
}
