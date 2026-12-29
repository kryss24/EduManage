import type { HonorPeriodKey, HonorRollFrequency } from '../api/types/honorRolls'

/** Mêmes périodes que `backend/apps/grades/honor_roll.py`. */
export const PERIODS_OF: Record<HonorRollFrequency, readonly HonorPeriodKey[]> = {
  SEQUENCE: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'],
  TRIMESTER: ['T1', 'T2', 'T3'],
  YEAR: ['AN'],
}

const number = (period: HonorPeriodKey) => Number(period[1])

/** Séquences dont les notes doivent être publiées */
export function sequencesOf(period: HonorPeriodKey): number[] {
  if (period === 'AN') return [1, 2, 3, 4, 5, 6]
  return period[0] === 'S' ? [number(period)] : [2 * number(period) - 1, 2 * number(period)]
}

export function periodLabel(period: HonorPeriodKey): string {
  if (period === 'AN') return 'Année'
  return `${period[0] === 'S' ? 'Séquence' : 'Trimestre'} ${number(period)}`
}

/** « au tableau d'honneur du trimestre 1 » */
export function ofPeriod(period: HonorPeriodKey): string {
  if (period === 'AN') return 'de l’année'
  return `${period[0] === 'S' ? 'de la' : 'du'} ${periodLabel(period).toLowerCase()}`
}

/** « pour sa moyenne de 16,40 / 20 au trimestre 1 » */
export function inPeriod(period: HonorPeriodKey): string {
  if (period === 'AN') return 'sur l’année'
  return `${period[0] === 'S' ? 'à la' : 'au'} ${periodLabel(period).toLowerCase()}`
}
