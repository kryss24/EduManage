import type { EntryStatus, GradeWorkflowStatus, PassStatus } from '../api/types/grades'
import type { AppreciationBand } from '../api/types/schoolSettings'

export const GRADE_WORKFLOW_LABELS: Record<GradeWorkflowStatus, string> = {
  OPEN: 'Ouverte',
  SUBMITTED: 'Soumise',
  VALIDATED: 'Validée',
  PUBLISHED: 'Publiée',
}

/** Valeur par défaut tant que l'école n'a pas réglé sa note de passage (Paramètres). */
export const PROVISIONAL_PASS_THRESHOLD = 10

export const GRADE_MIN = 0
export const GRADE_MAX = 20
export const GRADE_STEP = 0.25

export interface ParsedGradeResult {
  valid: boolean
  value: number | null
  error?: string
}

/**
 * Parse une note saisie par l'utilisateur (accepte la virgule ou le point comme séparateur
 * décimal). Valide que la note est comprise entre 0 et 20 selon la précision choisie par l'école.
 */
export function parseGradeInput(raw: string, step: number = GRADE_STEP): ParsedGradeResult {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return { valid: true, value: null }
  }
  const normalized = trimmed.replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return {
      valid: false,
      value: null,
      error: 'Saisissez un nombre valide entre 0 et 20 (ex. 14,5).',
    }
  }
  const numeric = Number(normalized)
  if (!Number.isFinite(numeric) || numeric < GRADE_MIN || numeric > GRADE_MAX) {
    return {
      valid: false,
      value: null,
      error: 'La note doit être comprise entre 0 et 20.',
    }
  }
  const scaled = Math.round(numeric * 100)
  if (scaled % Math.round(step * 100) !== 0) {
    return {
      valid: false,
      value: null,
      error:
        step === 1
          ? 'La note doit être un nombre entier (ex. 12).'
          : `La note doit respecter un pas de ${formatGradeNumber(step)} (ex. 12 ; ${formatGradeNumber(12 + step)}).`,
    }
  }
  return { valid: true, value: scaled / 100 }
}

/** Formate une note sur 20 avec virgule française (sans zéros inutiles). */
export function formatGradeNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—'
  }
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value)
}

/** Formate une note pour pré-remplir un champ de saisie (virgule française). */
export function toGradeInputText(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return ''
  }
  return String(value).replace('.', ',')
}

/** Calcule la moyenne arithmétique provisoire d'une matière à partir des notes saisies. */
export function computeProvisionalSubjectAverage(values: Array<number | null | undefined>): number | null {
  const numeric = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (numeric.length === 0) return null
  const sum = numeric.reduce((acc, v) => acc + v, 0)
  return Math.round((sum / numeric.length) * 100) / 100
}

/**
 * Calcule la moyenne pondérée provisoire d'un élève selon docs/modele-donnees.md :
 * Σ(note × coefficient) ÷ Σ(coefficients des matières notées).
 */
export function computeProvisionalWeightedAverage(
  items: ReadonlyArray<{ value: number | null | undefined; coefficient: number }>,
): number | null {
  let weightedSum = 0
  let coeffSum = 0
  for (const item of items) {
    if (
      typeof item.value === 'number' &&
      Number.isFinite(item.value) &&
      item.coefficient > 0
    ) {
      weightedSum += item.value * item.coefficient
      coeffSum += item.coefficient
    }
  }
  if (coeffSum <= 0) return null
  return Math.round((weightedSum / coeffSum) * 100) / 100
}

export function getProvisionalPassStatus(
  average: number | null | undefined,
  threshold = PROVISIONAL_PASS_THRESHOLD,
): PassStatus | null {
  if (average === null || average === undefined || !Number.isFinite(average)) {
    return null
  }
  return average >= threshold ? 'PASS' : 'FAIL'
}

export function classifyEntryStatus(gradedCount: number, totalCount: number): EntryStatus {
  if (totalCount <= 0 || gradedCount <= 0) {
    return 'NOT_STARTED'
  }
  if (gradedCount >= totalCount) {
    return 'COMPLETE'
  }
  return 'PARTIAL'
}

/** Barème par défaut, modifiable par l'école (Paramètres). Du plus haut au plus bas. */
export const DEFAULT_APPRECIATION_BANDS: AppreciationBand[] = [
  { min: 16, label: 'Excellent' },
  { min: 14, label: 'Très bien' },
  { min: 12, label: 'Bien' },
  { min: 10, label: 'Assez bien' },
  { min: 8, label: 'Passable' },
  { min: 0, label: 'Insuffisant' },
]

export function getProvisionalAppreciation(
  average: number | null | undefined,
  bands: AppreciationBand[] = DEFAULT_APPRECIATION_BANDS,
): string | null {
  if (average === null || average === undefined || !Number.isFinite(average)) {
    return null
  }
  return bands.find((band) => average >= band.min)?.label ?? null
}
