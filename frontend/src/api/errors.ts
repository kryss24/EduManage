import { ApiError } from './client'

const CONFLICT_MESSAGES: Record<string, string> = {
  year_archived:
    'Cette année scolaire est archivée : elle est en lecture seule et ne peut plus être modifiée.',
  year_has_dependencies:
    'Impossible de supprimer cette année scolaire car des séquences ou des classes y sont rattachées.',
  sequence_has_grades:
    'Impossible de supprimer cette séquence car des notes y sont déjà associées.',
  level_has_classrooms:
    'Impossible de supprimer ce niveau car des classes y sont rattachées.',
  classroom_has_dependencies:
    'Impossible de supprimer cette classe car des inscriptions, matières, affectations ou notes en dépendent.',
}

export function getConflictMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Une erreur inattendue est survenue.'
  }
  const knownMessage = error.code ? CONFLICT_MESSAGES[error.code] : undefined
  if (knownMessage) {
    return knownMessage
  }
  return error.message
}

export function extractFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.data) {
    return {}
  }
  const fieldErrors: Record<string, string> = {}
  for (const [key, value] of Object.entries(error.data)) {
    if (key === 'detail' || key === 'code' || key === 'sequence_number') {
      continue
    }
    if (Array.isArray(value) && typeof value[0] === 'string') {
      fieldErrors[key] = value[0]
    } else if (typeof value === 'string') {
      fieldErrors[key] = value
    }
  }
  return fieldErrors
}

export function extractSequenceError(
  error: unknown,
): { sequenceNumber?: number; message: string } | null {
  if (!(error instanceof ApiError)) return null
  const seqNum =
    error.data && typeof error.data.sequence_number === 'number'
      ? error.data.sequence_number
      : undefined
  return {
    sequenceNumber: seqNum,
    message: error.message,
  }
}

export function getHumanErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return getConflictMessage(error)
    }
    const fieldErrors = extractFieldErrors(error)
    const firstFieldError = Object.values(fieldErrors)[0]
    if (firstFieldError && !error.data?.detail) {
      return firstFieldError
    }
    return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Une erreur réseau est survenue.'
}
