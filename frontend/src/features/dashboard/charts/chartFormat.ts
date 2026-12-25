import type { AdminDashboardDto } from '../../../api/types/dashboards'

export type Data = { data: AdminDashboardDto }

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count > 1 ? many : one}`
}

// ---- Entrées et sorties ----
export const FLOW_IN = 'var(--color-primary)'

export const FLOW_OUT = 'var(--color-accent)'

export function monthLabel(month: string, style: 'short' | 'long') {
  return new Intl.DateTimeFormat('fr-FR', {
    month: style,
    timeZone: 'UTC',
    ...(style === 'long' && { year: 'numeric' }),
  }).format(new Date(`${month}-01T00:00:00Z`))
}

/** Repère rond de l'axe, juste au-dessus de la plus grande valeur (1, 2 ou 5 × 10ⁿ). */
export function axisTop(max: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, max)))
  return ([1, 2, 5].find((step) => step * power >= max) ?? 10) * power
}

// ---- Répartition des moyennes ----
export function rangeLabel({ min, max }: { min: number; max: number }) {
  if (min === 0) return `Moins de ${max}`
  return max === 20 ? `${min} et plus` : `${min} à ${max}`
}
