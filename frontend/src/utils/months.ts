/** Mois écrits « AAAA-MM », comme dans l'API. */

/** « Septembre », ou « Septembre 2026 ». */
export function monthName(month: string, withYear = false): string {
  const name = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: withYear ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`))
  return name.charAt(0).toUpperCase() + name.slice(1)
}

export function addMonths(month: string, count: number): string {
  const [year, index] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(year, index - 1 + count, 1)).toISOString().slice(0, 7)
}

/** Tous les mois de `first` à `last`, bornes comprises. */
export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = []
  for (let month = first; month <= last; month = addMonths(month, 1)) months.push(month)
  return months
}
