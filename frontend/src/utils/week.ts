/** Dates de semaine, en texte `AAAA-MM-JJ` : un fuseau horaire ne les décale jamais. */

const pad = (value: number) => String(value).padStart(2, '0')

export const toIsoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const parse = (iso: string) => new Date(`${iso}T12:00:00`)

export function addDays(iso: string, days: number): string {
  const date = parse(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

/** 1 : lundi, 7 : dimanche. */
export const weekday = (iso: string) => parse(iso).getDay() || 7

export const mondayOf = (iso: string) => addDays(iso, 1 - weekday(iso))

export const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

export const dayName = (day: number) => DAY_NAMES[day - 1]!

/** « 13 janvier » */
export const dayAndMonth = (iso: string) =>
  parse(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

/** « mercredi 13 janvier » */
export const longDay = (iso: string) => `${dayName(weekday(iso)).toLowerCase()} ${dayAndMonth(iso)}`

/** « Semaine du 11 au 15 janvier 2027 », d'un mois ou d'une année à l'autre si besoin. */
export function weekLabel(first: string, last: string): string {
  const [a, b] = [parse(first), parse(last)]
  const sameYear = a.getFullYear() === b.getFullYear()
  const start =
    sameYear && a.getMonth() === b.getMonth()
      ? String(a.getDate())
      : dayAndMonth(first) + (sameYear ? '' : ` ${a.getFullYear()}`)
  return `Semaine du ${start} au ${dayAndMonth(last)} ${b.getFullYear()}`
}
