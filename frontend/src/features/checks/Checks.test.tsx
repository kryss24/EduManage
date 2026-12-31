import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { mockDb, resetMockDb } from '../../mocks/db'
import { getMockSchoolSettings } from '../../mocks/schoolSettings'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

/** Un mercredi à 10 h : la démonstration a six constats à traiter. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-13T10:00:00') })
  resetMockDb({ latencyMs: 0 })
})
afterEach(() => void vi.useRealTimers())

function open(path: string) {
  seedMockSessionCookie('admin@ecole-demo-a.test')
  const { container } = renderApp([path])
  return { user: userEvent.setup(), container }
}
const rows = () =>
  within(screen.getByRole('table', { name: 'Situations à vérifier' })).getAllByRole('row').slice(1)

describe('Constats à vérifier', () => {
  it('montre le détail, puis range le constat traité avec son commentaire', async () => {
    const { user, container } = open('/attendance')
    await user.click(await screen.findByRole('tab', { name: 'À vérifier (6)' }))
    await user.click(await screen.findByRole('button', { name: /^Présente le matin, absente/ }))

    const panel = within(
      screen.getByRole('form', { name: /, présente le matin, absente l’après-midi$/ }),
    )
    expect(await panel.findByText(/^Carte scannée à .* Notée absente à 13:00/)).toBeInTheDocument()
    expect(panel.getByRole('link', { name: 'Voir l’élève' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/students\//),
    )
    expect(panel.getByRole('link', { name: 'Corriger l’appel' })).toHaveAttribute(
      'href',
      '/attendance?tab=roll-calls&date=2027-01-12',
    )
    expect(await axe(container)).toHaveNoViolations()

    await user.type(panel.getByLabelText('Commentaire (facultatif)'), 'Rentrée avec sa mère')
    await user.click(panel.getByRole('button', { name: 'Marquer comme traité' }))
    expect(await screen.findByText('Constat marqué comme traité.')).toBeInTheDocument()
    expect(await screen.findByRole('tab', { name: 'À vérifier (5)' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Présente le matin/ })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Traités' }))
    await user.click(await screen.findByRole('button', { name: /^Présente le matin/ }))
    expect(screen.getByText('Commentaire : Rentrée avec sa mère')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remettre à traiter' }))
    expect(await screen.findByRole('tab', { name: 'À vérifier (6)' })).toBeInTheDocument()
  })

  it('filtre par sujet sans changer le nombre à traiter', async () => {
    const { user } = open('/attendance?tab=checks')
    await screen.findByRole('button', { name: 'À traiter (6)' })
    expect(rows()).toHaveLength(6)
    await user.selectOptions(screen.getByLabelText('Montrer'), 'Pointage')
    await waitFor(() => expect(rows()).toHaveLength(3))
    expect(screen.getByRole('button', { name: 'À traiter (6)' })).toBeInTheDocument()
  })

  it('explique l’offre nécessaire au lieu d’une erreur', async () => {
    mockDb.schools.find((s) => s.id === SCHOOL_A_ID)!.plan = 'STANDARD'
    open('/attendance?tab=checks')
    expect(await screen.findByText(/^Avec l’offre Premium/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Réglages des contrôles et des alertes', () => {
  it('coupe un contrôle et change le seuil des absences répétées', async () => {
    const { user, container } = open('/settings?tab=checks')
    const hours = await screen.findByLabelText('Signaler à partir de')
    expect(hours).toHaveValue('10')
    expect(await axe(container)).toHaveNoViolations()
    await user.click(screen.getByRole('checkbox', { name: /^Appel non fait/ }))
    await user.clear(hours)
    await user.type(hours, '0')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(screen.getByText('Indiquez un nombre d’heures entre 1 et 200.')).toBeInTheDocument()
    await user.clear(hours)
    await user.type(hours, '6')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await screen.findByText('Réglages enregistrés, appliqués à toute l’école.')
    expect(getMockSchoolSettings(SCHOOL_A_ID)).toMatchObject({
      check_missing_roll_call: false,
      check_wrong_room: true,
      repeated_absence_hours: 6,
    })
    await user.click(screen.getByRole('checkbox', { name: /^Absences répétées/ }))
    expect(screen.queryByLabelText('Signaler à partir de')).toBeNull()
  })
})
