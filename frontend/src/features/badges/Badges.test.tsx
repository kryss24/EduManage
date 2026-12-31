import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { attendance, pupilsOf } from '../../mocks/attendance'
import { cardOf } from '../../mocks/badges'
import { checkIns } from '../../mocks/checkIns'
import { mockDb, resetMockDb } from '../../mocks/db'
import { server } from '../../mocks/node'
import { SCHOOL_A_ID } from '../../mocks/seed'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'
import { purgeOfflineData } from '../offline/db'
import { listRecords } from '../offline/records'
import { loadWeek } from '../offline/week'

const camera = vi.hoisted(() => ({ read: null as ((code: string) => void) | null }))
vi.mock('../checkins/useQrScanner', async () => {
  const { useEffect } = await import('react')
  return {
    useQrScanner: (active: boolean, onCode: (code: string) => void) => {
      useEffect(() => {
        camera.read = active ? onCode : null
        return () => {
          camera.read = null
        }
      })
      return { video: { current: null }, state: 'ready' }
    },
  }
})

const ADMIN = 'admin@ecole-demo-a.test'
const TEACHER = 'enseignant.cp1.fr@ecole-demo-a.test'
const TODAY = '2027-01-13'
const me = () => mockDb.users.find((u) => u.email === TEACHER)!
const cp1 = () => mockDb.classrooms.find((c) => c.name === 'CP1' && c.school === SCHOOL_A_ID)!
const nameOf = (p: { last_name: string; first_name: string }) => `${p.last_name} ${p.first_name}`
const callToday = () =>
  attendance().rollCalls.find((r) => r.classroom === cp1().id && r.date === TODAY)
async function scan(code: string) {
  await waitFor(() => expect(camera.read).not.toBeNull())
  act(() => camera.read!(code))
}

function setNetwork(isOnline: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(isOnline)
  fireEvent(window, new Event(isOnline ? 'online' : 'offline'))
}
/** Le navigateur se croit en ligne, mais plus rien ne passe. */
const cutServer = () => server.use(http.all('/api/*', () => HttpResponse.error()))
const weekKept = () =>
  waitFor(async () => expect(await loadWeek(me().id, SCHOOL_A_ID)).not.toBeNull())

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T07:34:00`) })
  resetMockDb({ latencyMs: 0 })
  URL.createObjectURL = vi.fn(() => 'blob:test')
  URL.revokeObjectURL = vi.fn()
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  await purgeOfflineData(me().id)
})

describe('Appel en scannant les cartes', () => {
  it('scanne, annule, note un élève sans carte, puis les autres absents', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    renderApp(['/my-lessons'])
    await user.click(await screen.findByRole('link', { name: 'Faire l’appel, Matin, CP1' }))
    await user.click(await screen.findByRole('link', { name: 'Scanner les cartes' }))
    const pupils = pupilsOf(cp1().id)
    const [first, second, third, fourth] = pupils
    await screen.findByText(`0 élève scanné sur ${pupils.length}`)

    await scan(cardOf(first!.id).code)
    expect(await screen.findByText('présent, 07:34')).toBeInTheDocument()
    await scan(cardOf(first!.id).code)
    expect(screen.getByRole('alert')).toHaveTextContent(`${nameOf(first!)} est déjà scanné.`)
    await scan('0'.repeat(32))
    expect(screen.getByRole('alert')).toHaveTextContent(/n’est pas celle d’un élève de CP1/)
    vi.setSystemTime(new Date(`${TODAY}T07:42:00`))
    await scan(cardOf(second!.id).code)
    expect(await screen.findByText('en retard de 12 min, 07:42')).toBeInTheDocument()
    vi.setSystemTime(new Date(`${TODAY}T07:43:00`))
    await scan(cardOf(third!.id).code)
    await user.click(screen.getByRole('button', { name: `Annuler le scan de ${nameOf(third!)}` }))
    expect(screen.getByText(`2 élèves scannés sur ${pupils.length}`)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Continuer vers l’appel' }))
    const line = (pupil = first!) => within(screen.getByRole('group', { name: nameOf(pupil) }))
    expect(screen.getByText(`Non scannés (${pupils.length - 2})`)).toBeInTheDocument()
    await user.click(line(third).getByRole('button', { name: 'Présent' }))
    await user.click(line(fourth).getByRole('button', { name: 'Retard' }))
    expect(screen.getByLabelText(`Minutes de retard, ${nameOf(fourth!)}`)).toHaveValue('13')
    expect(screen.getAllByText('sans carte')).toHaveLength(2)
    const absent = pupils.length - 4
    expect(screen.getByText(`2 présents, ${absent} absents, 2 retards`)).toBeInTheDocument()
    expect(screen.getByText(/ et .* seront notés absents\.$/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmer et terminer l’appel' }))

    expect(await screen.findByText('Terminé à 07:43')).toBeInTheDocument()
    const call = callToday()!
    expect(call.readings).toEqual({
      [first!.id]: new Date(`${TODAY}T07:34:00`).toISOString(),
      [second!.id]: new Date(`${TODAY}T07:42:00`).toISOString(),
      [third!.id]: null,
      [fourth!.id]: null,
    })
    const marks = attendance().absences.filter((a) => a.roll_call === call.id)
    expect(marks.filter((m) => m.status === 'ABSENT')).toHaveLength(absent)
  })

  it('retrouve les scans si l’application se ferme', async () => {
    seedMockSessionCookie(TEACHER)
    const path = `/roll-call?classroom=${cp1().id}&date=${TODAY}&start=07:30`
    const { unmount } = renderApp([`${path}&step=scan`])
    await screen.findByText(/^0 élève scanné/)
    await scan(cardOf(pupilsOf(cp1().id)[0]!.id).code)
    await screen.findByText(/^1 élève scanné/)
    unmount()
    renderApp([path])
    expect(await screen.findByText('Scannés (1)')).toBeInTheDocument()
  })
})

describe('Sans réseau', () => {
  it('pointe, fait l’appel, puis envoie tout une seule fois', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    const { unmount } = renderApp(['/my-lessons'])
    await weekKept()
    unmount()
    setNetwork(false)
    cutServer()

    // Application rouverte sans réseau
    renderApp(['/my-lessons'])
    expect(await screen.findByText('Aucun envoi pour l’instant')).toBeInTheDocument()
    expect(screen.getByText('Pas de réseau.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Pointer mon arrivée' }))
    await screen.findByLabelText('Image de la caméra')
    const room = mockDb.timetable.rooms.find((r) => r.name === 'Salle 1')!
    await scan(cardOf(pupilsOf(cp1().id)[0]!.id).code)
    expect(await screen.findByText(/n'est pas celui d'une salle/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Scanner à nouveau' }))
    await scan(room.id.replace('ee200000', 'c0de0000'))
    await screen.findByRole('heading', { name: 'Arrivée scannée à 07:34' })
    await user.click(screen.getByRole('link', { name: 'Faire l’appel de CP1' }))
    const pupils = pupilsOf(cp1().id)
    const line = within(await screen.findByRole('group', { name: nameOf(pupils[0]!) }))
    await user.click(line.getByRole('button', { name: 'Absent' }))
    await user.click(screen.getByRole('button', { name: 'Terminer l’appel' }))

    expect(await screen.findByText('À envoyer (2)')).toBeInTheDocument()
    expect(screen.getByText('Mon arrivée, Matin 07:30, scannée à 07:34')).toBeInTheDocument()
    expect(screen.getByText('Appel gardé dans le téléphone')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Envoyer maintenant' })).toBeDisabled()
    expect(callToday()).toBeUndefined()

    // Le réseau revient une heure plus tard
    vi.setSystemTime(new Date(`${TODAY}T08:40:00`))
    server.resetHandlers()
    setNetwork(true)
    await waitFor(() => expect(callToday()).toBeDefined())
    expect(callToday()!.done_at).toBe(new Date(`${TODAY}T07:34:00`).toISOString())
    expect(callToday()!.doubt).toBeUndefined()
    await waitFor(() => expect(screen.queryByText(/À envoyer/)).toBeNull())
    const arrival = checkIns().records.find((r) => r.date === TODAY && r.arrived_at === '07:34')
    expect(arrival).toMatchObject({ late_minutes: 0 })
    expect((await listRecords(me().id)).map((r) => r.state)).toEqual(['SENT', 'SENT'])
    expect(attendance().rollCalls.filter((r) => r.id === callToday()!.id)).toHaveLength(1)
  })

  it('garde l’appel quand le serveur ne répond pas, et montre un refus', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    renderApp([`/roll-call?classroom=${cp1().id}&date=${TODAY}&start=07:30`])
    const finish = await screen.findByRole('button', { name: 'Terminer l’appel' })
    await weekKept()
    cutServer()
    await user.click(finish)
    expect(await screen.findByText('À envoyer (1)')).toBeInTheDocument()

    server.resetHandlers()
    server.use(
      http.post('/api/attendance/roll-calls/', () =>
        HttpResponse.json(
          { detail: 'Cet appel est déjà terminé.', code: 'roll_call_already_done' },
          { status: 409 },
        ),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Envoyer maintenant' }))
    expect(await screen.findByText('Refusé')).toBeInTheDocument()
    expect(screen.getByText(/Cet appel est déjà terminé/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Effacer/ }))
    await waitFor(() => expect(screen.queryByText('Refusé')).toBeNull())
  })

  it('prévient avant une déconnexion, puis efface les classes du téléphone', async () => {
    seedMockSessionCookie(TEACHER)
    const user = userEvent.setup()
    renderApp([`/roll-call?classroom=${cp1().id}&date=${TODAY}&start=07:30`])
    const finish = await screen.findByRole('button', { name: 'Terminer l’appel' })
    await weekKept()
    cutServer()
    await user.click(finish)
    await screen.findByText('À envoyer (1)')
    await user.click(screen.getAllByRole('button', { name: 'Déconnexion' })[0]!)
    expect(await screen.findByText(/1 appel ou pointage/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Effacer et se déconnecter' }))
    await waitFor(async () => expect(await loadWeek(me().id, SCHOOL_A_ID)).toBeNull())
    expect(await listRecords(me().id)).toEqual([])
  })
})

describe('Direction', () => {
  it('imprime une carte et remplace celle qui est perdue', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    const pupil = pupilsOf(cp1().id)[0]!
    const { code } = cardOf(pupil.id)
    renderApp([`/students/${pupil.id}`])
    expect(
      await screen.findByText('Carte en service depuis le 7 septembre 2026.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'QR de l’élève' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Imprimer la carte' }))
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Déclarer la carte perdue' }))
    await user.type(screen.getByLabelText('Remarque (facultatif)'), 'Perdue dans le bus')
    await user.click(screen.getByRole('button', { name: 'Remplacer la carte' }))
    expect(
      await screen.findByText('Nouvelle carte créée. Il reste à l’imprimer.'),
    ).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Anciennes cartes' })
    expect(await within(table).findByText('Perdue dans le bus')).toBeInTheDocument()
    expect(within(table).getByText('Nouvelle année')).toBeInTheDocument()
    expect(cardOf(pupil.id).code).not.toBe(code)
  })

  it('voit les élèves sans carte et les heures douteuses', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    const call = attendance().rollCalls.find((r) => r.classroom === cp1().id)!
    const pupil = pupilsOf(cp1().id)[0]!
    Object.assign(call, { doubt: 'LATE', readings: { [pupil.id]: null } })
    renderApp([`/attendance?tab=roll-calls&date=${call.date}`])
    const button = await screen.findByRole('button', {
      name: `Corriger l’appel, CP1, ${call.label}`,
    })
    const row = within(button.closest('tr')!)
    expect(row.getByText('1 sans carte')).toBeInTheDocument()
    expect(row.getByText('Envoyé plus de 48 h après')).toBeInTheDocument()
    await user.click(button)
    expect(await screen.findByText(', sans carte')).toBeInTheDocument()
  })

  it('place le QR sur la carte de l’école, jamais trop petit', async () => {
    seedMockSessionCookie(ADMIN)
    const user = userEvent.setup()
    const template = mockDb.documentTemplates.find((t) => t.kind === 'student_card')!
    renderApp([`/settings/templates/${template.id}`])
    expect(await screen.findByText(/Placez le QR pour que/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'QR de l’élève' }))
    expect(screen.queryByText(/Placez le QR pour que/)).toBeNull()
    const size = screen.getByLabelText('Taille (mm)')
    await user.clear(size)
    await user.type(size, '10{Enter}')
    expect(size).toHaveValue('18')
    await user.click(screen.getByRole('button', { name: 'Retirer du modèle' }))
    expect(screen.getByText(/Placez le QR pour que/)).toBeInTheDocument()
  })
})
