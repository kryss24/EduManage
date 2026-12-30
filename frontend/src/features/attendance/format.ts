import type { MarkStatus, RollCallTarget } from '../../api/types/attendance'
import { dayAndMonth, weekday, addDays, toIsoDate } from '../../utils/week'

/** « 3 absences », « 1 retard », « 0 présent » */
export const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

export function markText(status: MarkStatus, minutes: number): string {
  if (status === 'PRESENT') return 'Présent'
  return status === 'ABSENT' ? 'Absent' : `Retard de ${minutes} min`
}

/** Heure de l'appareil : « 07:41 » */
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** « 13 janvier », « du 13 janvier au 15 janvier » */
export const daysText = (start: string, end: string) =>
  start === end ? dayAndMonth(start) : `du ${dayAndMonth(start)} au ${dayAndMonth(end)}`

/** Aujourd'hui, ou vendredi pendant le week-end : les derniers appels à regarder. */
export function lastSchoolDate(now = new Date()): string {
  const today = toIsoDate(now)
  const day = weekday(today)
  return day > 5 ? addDays(today, 5 - day) : today
}

export const rollCallPath = ({ classroom, date, start_time }: RollCallTarget) =>
  `/roll-call?${new URLSearchParams({ classroom, date, start: start_time })}`

/** Minutes saisies, ou `null` si ce n'est pas un nombre utilisable. */
export function readMinutes(text: string): number | null {
  const minutes = Number(text)
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= 600 ? minutes : null
}

export const FILTER =
  'min-h-10 rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm'
