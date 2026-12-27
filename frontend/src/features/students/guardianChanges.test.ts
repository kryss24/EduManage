import { describe, expect, it } from 'vitest'
import { changedGuardians, warningText } from './guardianChanges'

const known = [
  {
    guardian_id: 'g1',
    first_name: 'Paul',
    last_name: 'Ndongo',
    phone: '+237 677889900',
    relationship: 'FATHER' as const,
  },
]

describe('Fiche d’un tuteur corrigée depuis l’élève', () => {
  it('ne renvoie que les fiches modifiées, sans les nouveaux tuteurs', () => {
    const same = { ...known[0]!, email: '' }
    expect(changedGuardians(known, [same, { last_name: 'Neuf', phone: '1' }])).toEqual([])
    expect(changedGuardians(known, [{ ...same, last_name: ' Ndong ' }])).toEqual([
      {
        id: 'g1',
        payload: { first_name: 'Paul', last_name: 'Ndong', phone: '+237 677889900', email: '' },
      },
    ])
  })

  it('ajoute les avertissements du serveur au message', () => {
    expect(warningText({})).toBe('')
    expect(warningText({ warnings: ['Compte non créé.'] })).toBe(' Compte non créé.')
  })
})
