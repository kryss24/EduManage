import type { ParentConsentsDto, PhotoChoices } from '../api/types/legal'
import { mockDb } from './db'

export interface MockConsentRecord
  extends Pick<ParentConsentsDto, 'accepted_version' | 'accepted_at'> {
  photo_consents: PhotoChoices
}

/** Élèves dont ce compte est tuteur, toutes écoles comprises. */
export function childrenOf(userId: string): Set<string> {
  const mine = mockDb.guardians.filter((g) => g.user === userId).map((g) => g.id)
  return new Set(
    mockDb.studentGuardians.filter((sg) => mine.includes(sg.guardian)).map((sg) => sg.student),
  )
}

/** Pour cet enfant, un seul refus suffit, même si l'autre parent est d'accord. */
export function isPhotoRefused(studentId: string): boolean {
  return [...mockDb.parentConsents].some(
    ([userId, consent]) =>
      consent.photo_consents[studentId] === 'REFUSED' && childrenOf(userId).has(studentId),
  )
}
