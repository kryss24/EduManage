import { useEffect, useState } from 'react'
import { toIsoDate } from '../../utils/week'

/** Heure de l'appareil, relue chaque demi-minute. `offset` : écart avec le serveur. */
export function useClock(offset = 0) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const moment = new Date(now + offset)
  return { today: toIsoDate(moment), time: moment.toTimeString().slice(0, 5) }
}
