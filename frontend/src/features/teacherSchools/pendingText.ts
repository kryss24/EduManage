import { countPending, type OfflineGrid } from '../offline/db'

/** Notes de cette école gardées sur l'appareil. */
export function pendingText(grids: OfflineGrid[], schoolId: string) {
  const count = grids
    .filter((g) => g.school?.id === schoolId)
    .reduce((sum, g) => sum + countPending(g), 0)
  return count > 0 ? `${count} note${count > 1 ? 's' : ''} à envoyer` : null
}
