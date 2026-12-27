import type { PublisherDto } from '../../api/types/legal'
import { DEMO_CASHIER_PARENT } from './constants'
import type { MockDatabaseState } from './types'

/** À augmenter à chaque changement important des conditions : chaque parent les relit. */
export const TERMS_VERSION = '1'

export const EMPTY_PUBLISHER: PublisherDto = {
  name: '',
  legal_form: '',
  address: '',
  city: '',
  country: '',
  trade_register: '',
  tax_id: '',
  publication_director: '',
  contact_email: '',
  phone: '',
  host: '',
  updated_at: null,
}

/** Seul le compte « Caisse et parent » n'a pas encore vu l'écran de première connexion. */
export function seedConsents(db: MockDatabaseState) {
  for (const { id, user } of db.guardians) {
    const account = db.users.find((u) => u.id === user)
    if (!account || account.email === DEMO_CASHIER_PARENT) continue
    // Un même parent a une fiche de tuteur par école
    const known = db.parentConsents.get(account.id)?.photo_consents
    const children = db.studentGuardians.filter((link) => link.guardian === id)
    db.parentConsents.set(account.id, {
      accepted_version: TERMS_VERSION,
      accepted_at: '2025-09-01T08:00:00Z',
      photo_consents: {
        ...known,
        ...Object.fromEntries(children.map((link) => [link.student, 'ALLOWED' as const])),
      },
    })
  }
}
