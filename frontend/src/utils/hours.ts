/** Durées en minutes, comme dans l'API. */

/** « 2 h », « 1 h 30 », « 45 min » */
export function hoursShort(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  if (!hours) return rest ? `${rest} min` : '0 h'
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`
}

/** « 1 h validée », « 6 h validées » */
export const hoursWith = (minutes: number, word: string) =>
  `${hoursShort(minutes)} ${word}${minutes >= 120 ? 's' : ''}`
