import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { checkIns } from '../../mocks/checkIns'
import { mockDb, resetMockDb } from '../../mocks/db'
import { getMockSchoolSettings } from '../../mocks/schoolSettings'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const camera = vi.hoisted(() => ({ code: '' }))
vi.mock('./useQrScanner', async () => {
  const { useEffect } = await import('react')
  return {
    useQrScanner: (active: boolean, onCode: (code: string) => void) => {
      useEffect(() => {
        if (active && camera.code) onCode(camera.code)
      }, [active, onCode])
      return { video: { current: null }, state: 'ready' }
    },
  }
})

const ADMIN = 'admin@ecole-demo-a.test'
const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const TODAY = '2027-01-13'

const me = () => mockDb.teachers.find((t) => t.school === SCHOOL_A_ID && t.email === TEACHER)!
const roomNamed = (name: string) => mockDb.timetable.rooms.find((r) => r.name === name)!
const codeOf = (name: string) => roomNamed(name).id.replace('ee200000', 'c0de0000')
const today = (teacher: string) =>
  checkIns().records.find((r) => r.teacher === teacher && r.date === TODAY)

/** Un mercredi à 7 h 26 : le pointage du matin est ouvert. */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T07:26:00`) })
  resetMockDb({ latencyMs: 0 })
  camera.code = ''
})
afterEach(() => vi.useRealTimers())

describe('Pointer mon arrivée', () => {
  it('note l’arrivée depuis « Mes cours », puis propose l’appel', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    camera.code = codeOf('Salle 1')
    renderApp(['/my-lessons'])
    await user.click(await screen.findByRole('link', { name: 'Pointer mon arrivée' }))

    expect(await screen.findByRole('heading', { name: 'Arrivée notée à 07:26' })).toBeInTheDocument()
    expect(screen.getByText('Salle 1')).toBeInTheDocument()
    expect(screen.getByText('Matin · 07:26 · À l’heure')).toBeInTheDocument()
    expect(today(me().id)).toMatchObject({ arrived_at: '07:26', late_minutes: 0, other_room: null })
    await user.click(screen.getByRole('link', { name: 'Faire l’appel de CP1' }))
    expect(await screen.findByRole('button', { name: 'Terminer l’appel' })).toBeInTheDocument()
  })

  it('note une arrivée en retard dans une autre salle', async () => {
    vi.setSystemTime(new Date(`${TODAY}T07:49:00`))
    seedMockSessionCookie(TEACHER)
    camera.code = codeOf('Bibliothèque')
    renderApp(['/check-in'])
    expect(await screen.findByText('Retard de 19 min')).toBeInTheDocument()
    expect(
      screen.getByText('Salle prévue : Salle 1. La direction en est informée.'),
    ).toBeInTheDocument()
  })

  it('explique un QR refusé et laisse scanner à nouveau', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    camera.code = 'une-autre-affiche'
    renderApp(['/check-in'])
    expect(await screen.findByText(/Ce QR n'est pas celui d'une salle/)).toBeInTheDocument()
    camera.code = codeOf('Salle 1')
    await user.click(screen.getByRole('button', { name: 'Scanner à nouveau' }))
    expect(await screen.findByRole('heading', { name: /Arrivée notée/ })).toBeInTheDocument()
  })

  it('n’ouvre pas la caméra trop tôt, ni quand l’école n’utilise pas le pointage', async () => {
    vi.setSystemTime(new Date(`${TODAY}T07:00:00`))
    seedMockSessionCookie(TEACHER)
    const { unmount } = renderApp(['/check-in'])
    expect(await screen.findByText(/s’ouvrira un peu avant 07:30/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Image de la caméra')).toBeNull()
    unmount()

    mockDb.schoolSettings.set(SCHOOL_A_ID, { check_in_enabled: false })
    renderApp(['/my-lessons'])
    await screen.findByText(/de cours cette semaine/)
    expect(screen.queryByText('Mon arrivée')).toBeNull()
  })
})

describe('Arrivées suivies par la direction', () => {
  it('note une arrivée oubliée, avec un motif obligatoire', async () => {
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`))
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/attendance?tab=teachers'])
    const summary = await screen.findByText(/enseignants attendus le matin/)
    expect(summary).toHaveTextContent(/1 en retard, 1 dans une autre salle/)
    const table = within(screen.getByRole('table', { name: 'Arrivées des enseignants' }))
    const row = table.getAllByRole('row').find((r) => within(r).queryByText('Pas de pointage'))!
    const name = within(row).getByRole('button').textContent!
    await user.click(within(row).getByRole('button'))

    const panel = within(screen.getByRole('form', { name: `Arrivée de ${name}` }))
    expect(panel.getByLabelText('Arrivée à')).toHaveValue('07:30')
    expect(panel.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.type(panel.getByLabelText('Motif *'), 'réseau coupé')
    await user.click(panel.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText(`Arrivée de ${name} enregistrée.`)).toBeInTheDocument()
    expect(
      await screen.findByText(/pas de pointage devient présent à 07:30\. Motif : réseau coupé/),
    ).toBeInTheDocument()
  })

  it('délie le téléphone et enregistre un contrat à l’heure', async () => {
    vi.setSystemTime(new Date(`${TODAY}T10:00:00`))
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp([`/teachers/${me().id}`])
    await user.click(await screen.findByRole('button', { name: 'Délier ce téléphone' }))
    expect(await screen.findByText(/Aucun téléphone lié/)).toBeInTheDocument()
    expect(checkIns().phones.has(me().id)).toBe(false)
    expect(screen.getByRole('heading', { name: 'Arrivées de janvier' })).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /Vacataire/ }))
    const save = screen.getByRole('button', { name: 'Enregistrer' })
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText('Taux horaire'), '2 500')
    await user.click(save)
    expect(await screen.findByText('Contrat enregistré.')).toBeInTheDocument()
    expect(me()).toMatchObject({ contract_type: 'HOURLY', hourly_rate: 2500 })
  })
})

describe('Réglages du pointage', () => {
  it('enregistre les délais et refuse une valeur impossible', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/settings?tab=check-in'])
    const late = await screen.findByLabelText('En retard à partir de')
    await user.clear(late)
    await user.type(late, '90')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Indiquez un nombre de minutes entre 1 et 60.')).toBeVisible()
    await user.clear(late)
    await user.type(late, '20')
    await user.click(screen.getByRole('radio', { name: /À chaque cours/ }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(getMockSchoolSettings(SCHOOL_A_ID)).toMatchObject({
        check_in_late_after: 20,
        check_in_mode: 'LESSON',
      }),
    )
  })

  it('renouvelle un QR après confirmation : l’affiche imprimée change', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    renderApp(['/settings?tab=check-in'])
    await user.click(await screen.findByRole('button', { name: 'Renouveler le QR, Salle 1' }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Renouveler' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(checkIns().codes.has(roomNamed('Salle 1').id)).toBe(true)
    await user.click(screen.getByRole('link', { name: 'Imprimer le QR, Salle 1' }))
    expect(await screen.findByRole('heading', { name: 'Affiche de la Salle 1' })).toBeVisible()
    expect(screen.getByRole('img', { name: 'QR de la Salle 1' })).toBeInTheDocument()
    expect(screen.getAllByText(/QR créé le 13 janvier 2027/)).toHaveLength(2)
  })
})
