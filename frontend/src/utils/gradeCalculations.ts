import type { EntryStatus, GradeWorkflowStatus, PassStatus } from '../api/types/grades'

export const GRADE_WORKFLOW_LABELS: Record<GradeWorkflowStatus, string> = {
  OPEN: 'Ouverte',
  SUBMITTED: 'Soumise',
  VALIDATED: 'Validée',
  PUBLISHED: 'Publiée',
}

/**
 * Seuil provisoire de réussite sur 20 (constante unique, étiquetée « à valider »
 * conformément à docs/modele-donnees.md et docs/api-contracts/grades.md).
 */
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
 * décimal). Valide que la note est comprise entre 0 et 20 par pas de 0,25.
 */
export function parseGradeInput(raw: string): ParsedGradeResult {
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
  if (scaled % Math.round(GRADE_STEP * 100) !== 0) {
    return {
      valid: false,
      value: null,
      error: 'La note doit respecter un pas de 0,25 (ex. 12 ; 12,25 ; 12,5 ; 12,75).',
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

export function getProvisionalPassStatus(average: number | null | undefined): PassStatus | null {
  if (average === null || average === undefined || !Number.isFinite(average)) {
    return null
  }
  return average >= PROVISIONAL_PASS_THRESHOLD ? 'PASS' : 'FAIL'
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

/**
 * Seuils provisoires d'appréciation (à valider avec l'équipe pédagogique
 * conformément à docs/modele-donnees.md et docs/api-contracts/grade-workflow.md).
 */
export function getProvisionalAppreciation(average: number | null | undefined): string | null {
  if (average === null || average === undefined || !Number.isFinite(average)) {
    return null
  }
  if (average >= 16) return 'Excellent'
  if (average >= 14) return 'Très bien'
  if (average >= 12) return 'Bien'
  if (average >= 10) return 'Assez bien'
  if (average >= 8) return 'Passable'
  return 'Insuffisant'
}
