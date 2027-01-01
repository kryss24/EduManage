import type { GuardianInput, StudentDetailDto, StudentGuardianDto } from '../../api/types/students'

/**
 * Tuteurs déjà connus dont la fiche a été corrigée. Ils passent par leur propre route :
 * enregistrer l'élève relie un tuteur à son numéro, sans changer son nom.
 */
export function changedGuardians(known: StudentGuardianDto[], edited: GuardianInput[]) {
  return edited.flatMap((guardian) => {
    const before = known.find((g) => g.guardian_id === guardian.guardian_id)
    if (!before) return []
    const payload = {
      first_name: (guardian.first_name ?? '').trim(),
      last_name: guardian.last_name.trim(),
      phone: guardian.phone.trim(),
      email: (guardian.email ?? '').trim(),
    }
    const isSame =
      payload.first_name === before.first_name &&
      payload.last_name === before.last_name &&
      payload.phone === before.phone &&
      payload.email === (before.email ?? '')
    return isSame ? [] : [{ id: before.guardian_id, payload }]
  })
}

/** Ce que le serveur n'a pas pu faire, ajouté au message de réussite. */
export function warningText({ warnings = [] }: Pick<StudentDetailDto, 'warnings'>): string {
  return warnings.length > 0 ? ` ${warnings.join(' ')}` : ''
}

/** Le numéro d'un tuteur déjà connu peut mener à une fiche qui a son compte : rien ne part alors. */
export function invitedText(guardians: GuardianInput[]): string {
  const invited = guardians.filter((g) => g.create_account).length
  if (invited === 0) return ''
  return invited > 1
    ? ' Les parents invités reçoivent un e-mail, sauf s’ils ont déjà un compte.'
    : ' Le parent invité reçoit un e-mail, sauf s’il a déjà un compte.'
}
