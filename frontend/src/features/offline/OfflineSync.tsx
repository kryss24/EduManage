import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { listGrids } from './db'
import { KeepOfflineWeek } from './KeepOfflineWeek'
import { listRecords } from './records'
import { syncPending } from './sync'
import { useOfflineRecords } from './useOfflineAttendance'
import { useIsOnline, useOfflineGrids } from './useOfflineGrids'

const CHECK_EVERY_MS = 15_000
const CHANGED = ['grades', 'dashboards', 'attendance']

/** Envoie ce qui attend sur l'appareil au retour du réseau, puis à intervalles espacés. */
export function OfflineSync() {
  const { user, reauthRequired } = useAuth()
  const queryClient = useQueryClient()
  const isOnline = useIsOnline()
  const hasGrids = useOfflineGrids().length > 0
  const hasRecords = useOfflineRecords().some((record) => record.state === 'WAITING')
  const owner = user?.id
  // Appels et arrivées partent de l'espace enseignant : ailleurs, le serveur les refuserait
  const canSendRecords = user?.role === 'TEACHER' && hasRecords

  useEffect(() => {
    if (!owner || !(hasGrids || canSendRecords)) return
    const check = async (force: boolean) => {
      // Efface aussi les grilles expirées
      const grids = await listGrids(owner)
      const records = canSendRecords ? await listRecords(owner) : []
      const isWaiting =
        grids.some((g) => Object.keys(g.edits).length > 0) ||
        records.some((r) => r.state === 'WAITING')
      if (reauthRequired || !isWaiting) return
      if (await syncPending(owner, { force })) {
        await queryClient.invalidateQueries({
          predicate: ({ queryKey }) => CHANGED.some((key) => queryKey.includes(key)),
        })
      }
    }
    if (isOnline) void check(true)
    const timer = window.setInterval(() => void check(false), CHECK_EVERY_MS)
    return () => window.clearInterval(timer)
  }, [owner, hasGrids, canSendRecords, isOnline, reauthRequired, queryClient])

  return <KeepOfflineWeek />
}
