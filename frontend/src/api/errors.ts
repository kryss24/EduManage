import { ApiError } from './client'
import type { GradeWorkflowMissingSubjectDto } from './types/grades'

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
  school_name_taken: 'Une école avec ce nom existe déjà.',
  cannot_deactivate_self: 'Vous ne pouvez pas désactiver votre propre compte.',
  student_has_dependencies:
    'Impossible de supprimer cet élève car des notes, paiements ou inscriptions y sont associés.',
  guardian_already_linked: 'Ce tuteur est déjà rattaché à cet élève.',
  photo_refused: 'Un parent a refusé la photo de cet élève.',
  terms_outdated: 'Les conditions ont changé. Relisez-les avant de continuer.',
  licence_cycle: 'Deux licences ne peuvent pas se contenir l’une l’autre.',
  licence_included: 'Une autre licence contient tout de celle-ci. Retirez-la d’abord de l’autre.',
  last_guardian_required: 'Un élève doit conserver au moins un tuteur rattaché.',
  section_already_assigned:
    'Cette classe possède déjà un enseignant affecté pour cette section linguistique.',
  teacher_has_assignments:
    'Impossible de modifier la section linguistique tant que cet enseignant est affecté à une classe ou porte des matières.',
  teacher_has_subjects_in_classroom:
    'Impossible de retirer cet enseignant car il est titulaire de matières dans cette classe.',
  teacher_has_dependencies:
    'Impossible de supprimer cet enseignant car des affectations, matières ou notes y sont rattachées.',
  subject_already_exists: 'Cette matière existe déjà dans cette classe.',
  subject_has_grades:
    'Impossible de supprimer cette matière car des notes y sont déjà saisies.',
  fee_config_already_exists:
    'Une configuration de pension existe déjà pour cette classe et cette année.',
  fee_config_has_payments:
    'Impossible de modifier ou supprimer cette configuration car des paiements y sont déjà associés.',
  target_already_configured:
    'Une ou plusieurs classes cibles possèdent déjà une configuration de pension. Cochez le remplacement pour écraser.',
  sequence_locked:
    'Cette séquence est verrouillée (soumise, validée ou publiée) et ne peut plus être modifiée.',
  fee_config_missing:
    "Aucune configuration de pension n'existe pour cette classe sur cette année scolaire.",
  installment_already_paid: 'Cette tranche est déjà entièrement soldée.',
  idempotency_conflict:
    "Cette clé d'idempotence a déjà été utilisée pour un autre paiement différent.",
  payment_already_cancelled: 'Ce paiement a déjà été annulé.',
  incomplete_grades:
    'Toutes les notes de la classe doivent être saisies avant de soumettre pour validation.',
  invalid_workflow_transition:
    "Cette action de validation n'est pas autorisée dans l'état actuel des notes.",
  publication_irreversible:
    'Ces notes sont déjà publiées de manière irréversible et ne peuvent plus être renvoyées.',
  sequence_not_published:
    'Le bulletin ne peut être téléchargé qu’après publication définitive des notes de cette séquence.',
  export_not_ready:
    'L’export groupé est encore en cours de préparation.',
  idempotency_key_reused:
    'Cet envoi a déjà servi à un autre enregistrement. Fermez la fenêtre et recommencez.',
  student_has_payments:
    'Cet élève a déjà payé dans sa classe : il ne peut plus en changer cette année.',
  student_has_grades:
    'Cet élève a déjà des notes dans sa classe : il ne peut plus en changer cette année.',
  notice_changed: 'Ce mot a été modifié entre-temps. Relisez-le avant de décider.',
  notice_already_published: 'Ce mot est déjà publié.',
  notice_expired: 'La date de fin de ce mot est passée. Son auteur doit la corriger.',
  salary_already_paid:
    'Le salaire de cet enseignant a déjà été enregistré pour le mois sélectionné.',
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
  if (error instanceof TypeError) {
    return 'Erreur réseau : impossible de joindre le serveur.'
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'Une erreur réseau est survenue.'
}

export function extractMissingGradeItems(error: unknown): GradeWorkflowMissingSubjectDto[] {
  if (!(error instanceof ApiError) || !error.data) {
    return []
  }
  const items = error.data.missing_items
  if (!Array.isArray(items)) {
    return []
  }
  return items as GradeWorkflowMissingSubjectDto[]
}

/** Tous les messages d'une liste envoyée d'un coup : tranches, matières. */
export function extractListErrors(error: unknown, field: string): string[] {
  const found = error instanceof ApiError ? error.data?.[field] : undefined
  return Array.isArray(found) ? found.filter((item) => typeof item === 'string') : []
}

/** Erreurs d'un objet contenu dans l'envoi : `{ admin: { email: [...] } }` → `admin.email`. */
export function extractNestedErrors(error: unknown, field: string): Record<string, string> {
  const nested = error instanceof ApiError ? error.data?.[field] : undefined
  if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return {}
  return Object.fromEntries(
    Object.entries(nested).map(([key, messages]) => [
      `${field}.${key}`,
      String(Array.isArray(messages) ? messages[0] : messages),
    ]),
  )
}
