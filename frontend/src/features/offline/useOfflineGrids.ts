import { useEffect, useState, useSyncExternalStore } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { listGrids, onOfflineChange, type OfflineGrid } from './db'

const EMPTY: OfflineGrid[] = []

/** Grilles gardées sur cet appareil pour la personne connectée. */
export function useOfflineGrids(): OfflineGrid[] {
  const { user } = useAuth()
  const owner = user?.id
  const [state, setState] = useState<{ owner: string; grids: OfflineGrid[] } | null>(null)

  useEffect(() => {
    if (!owner) return
    let active = true
    const load = () => {
      listGrids(owner).then(
        (grids) => {
          if (active) setState({ owner, grids })
        },
        // Stockage refusé (navigation privée) : l'application marche sans mode hors connexion
        () => undefined,
      )
    }
    load()
    const stop = onOfflineChange(load)
    return () => {
      active = false
      stop()
    }
  }, [owner])

  return state && state.owner === owner ? state.grids : EMPTY
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine)
}
