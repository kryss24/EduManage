import type { HourDto, HourStatus, PaidLineDto } from '../../api/types/payroll'
import { formatMoney } from '../../utils/formatters'
import { hoursShort, hoursWith } from '../../utils/hours'
import { addMonths } from '../../utils/months'
import { DAY_NAMES, dayAndMonth, weekday } from '../../utils/week'

export const STATUS_LABELS: Record<HourStatus, string> = {
  PENDING: 'À valider',
  VALIDATED: 'Validée',
  REJECTED: 'Rejetée',
  NOT_COUNTED: 'Non comptée',
}

export const currentMonth = () => new Date().toISOString().slice(0, 7)

/** Ce mois et les onze précédents. */
export const recentMonths = () =>
  Array.from({ length: 12 }, (_, index) => addMonths(currentMonth(), -index))

/** « Lundi 25 janvier » */
export const dayText = (date: string) => `${DAY_NAMES[weekday(date) - 1]} ${dayAndMonth(date)}`

export const hoursPath = (teacher: string, month: string) =>
  `/finance/hours/${teacher}?month=${month}`

const inMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** « Arrivée à 07:52, 22 min après le début. » */
export function arrivalText({ arrived_at, start_time, wrong_room, cause }: HourDto): string {
  if (cause === 'ABSENT') return 'Noté absent.'
  if (!arrived_at) return 'Aucune arrivée notée.'
  const late = inMinutes(arrived_at) - inMinutes(start_time)
  const delay = late > 0 ? `, ${late} min après le début` : ''
  return `Arrivée à ${arrived_at}${delay}.${wrong_room ? ` Autre salle scannée : ${wrong_room}.` : ''}`
}

/** « − 3 000 FCFA » */
export const signedMoney = (amount: number) =>
  amount < 0 ? `− ${formatMoney(-amount)}` : formatMoney(amount)

/** Ligne du calcul : « 36 h validées × 1 500 FCFA ». Le libellé dit déjà tout pour les autres. */
export function lineText({ kind, label, minutes, rate }: PaidLineDto): string {
  if (minutes === null || rate === null || kind === 'CORRECTION') return label
  const rated = `${kind === 'HOURS' ? hoursWith(minutes, 'validée') : hoursShort(minutes)} × ${formatMoney(rate)}`
  return kind === 'HOURS' ? rated : `${label} : ${rated}`
}
