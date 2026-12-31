import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { onOfflineChange } from './db'
import { listRecords, type OfflineRecord } from './records'
import { loadWeek, type OfflineWeek } from './week'

/** Relu à chaque changement des données locales. `undefined` : pas encore lu. */
function useLocal<T>(key: string | null, load: () => Promise<T>): T | undefined {
  const [state, setState] = useState<{ key: string; value: T | undefined } | null>(null)
  useEffect(() => {
    if (!key) return
    let active = true
    const read = () => {
      load().then(
        (value) => active && setState({ key, value }),
        // Stockage refusé : l'application marche, sans mode hors connexion
        () => undefined,
      )
    }
    read()
    const stop = onOfflineChange(read)
    return () => {
      active = false
      stop()
    }
    // `load` ne dépend que de `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state?.key === key ? state?.value : undefined
}

const NONE: OfflineRecord[] = []

/** Appels et arrivées de la personne connectée, toutes écoles confondues. */
export function useOfflineRecords(): OfflineRecord[] {
  const owner = useAuth().user?.id
  return useLocal(owner ?? null, () => listRecords(owner!)) ?? NONE
}

/** Semaine gardée pour l'école ouverte. `null` : rien sur cet appareil. */
export function useOfflineWeek(): OfflineWeek | null | undefined {
  const { user, effectiveSchoolId: school } = useAuth()
  const key = user && school ? `${user.id}:${school}` : null
  return useLocal(key, () => loadWeek(user!.id, school!))
}
