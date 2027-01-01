import type { GuardianInput } from '../../api/types/students'

export const NO_PARENT_SPACE =
  'L’offre de votre école ne comprend pas l’espace parent : les parents ne peuvent pas être invités.'

/**
 * Faut-il inviter ce tuteur ? Sans choix de la direction, un nouveau tuteur l'est dès que son
 * adresse est saisie ; une fiche déjà connue ne l'est que si on le demande.
 */
export function wantsInvitation(guardian: GuardianInput): boolean {
  if (guardian.has_account || !guardian.email?.trim()) return false
  return guardian.create_account ?? !guardian.guardian_id
}

export function guardianInviteHint(guardian: Pick<GuardianInput, 'email'>): string {
  return guardian.email?.trim()
    ? 'Un e-mail partira à cette adresse, pour suivre la scolarité depuis son téléphone.'
    : 'Ajoutez une adresse e-mail pour l’inviter.'
}
