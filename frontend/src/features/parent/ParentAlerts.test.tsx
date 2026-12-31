import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { alertParents } from '../../mocks/attendanceAlerts'
import { attendance } from '../../mocks/attendance'
import { mockDb, resetMockDb } from '../../mocks/db'
import { renderApp, seedMockSessionCookie } from '../../test/renderApp'

const PARENT = 'parent@ecole-demo-a.test'
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/ce-telephone'

/** Un téléphone qui sait recevoir des alertes, sans service d'envoi. */
function installPhone(answer: NotificationPermission = 'granted') {
  let current: object | null = null
  const subscription = {
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'cle', auth: 'secret' } }),
    unsubscribe: () => ((current = null), Promise.resolve(true)),
  }
  const registration = {
    showNotification: vi.fn(() => Promise.resolve()),
    pushManager: {
      getSubscription: () => Promise.resolve(current),
      subscribe: () => Promise.resolve((current = subscription)),
    },
  }
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', {
    permission: 'default',
    requestPermission: () => Promise.resolve(answer),
  })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      getRegistration: () => Promise.resolve(registration),
    }),
  })
  return { registration, isSubscribed: () => current !== null }
}

function open(path: string) {
  seedMockSessionCookie(PARENT)
  const { container } = renderApp([path])
  return { user: userEvent.setup(), container }
}
const devices = () => {
  const parent = mockDb.users.find((u) => u.email === PARENT)!
  return mockDb.alertDevices.filter((d) => d.user === parent.id)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-13T10:00:00') })
  resetMockDb({ latencyMs: 0 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('Alertes d’absence dans les notifications', () => {
  it('ouvre directement le motif du jour, puis marque le message comme lu', async () => {
    const { user, container } = open('/parent/notifications')
    const line = (await screen.findByRole('heading', { name: /est notée absente/ })).closest('li')!
    expect(within(line).getByText('Mardi 12 janvier, le matin. Appel terminé à 07:36.')).toBeVisible()
    expect(await axe(container)).toHaveNoViolations()
    await user.click(within(line).getByRole('link', { name: /^Envoyer un motif/ }))
    expect(
      await screen.findByRole('form', { name: 'Motif de l’absence du 12 janvier' }),
    ).toBeInTheDocument()
    const alert = () => mockDb.parentNotifications.find((n) => n.title.endsWith('notée absente'))!
    await waitFor(() => expect(alert().is_read).toBe(true))
  })

  it('n’alerte qu’une fois, puis rassure après une correction', async () => {
    const call = attendance().rollCalls.find((r) => r.date === '2027-01-12')!
    const student = mockDb.parentNotifications.find((n) => n.event)!.student_id!
    const about = () => mockDb.parentNotifications.filter((n) => n.event?.includes(`12:AM:${student}`))
    alertParents(call, [{ student, status: 'ABSENT', late_minutes: 0 }])
    expect(about()).toHaveLength(1)
    alertParents(call, [{ student, status: 'PRESENT', late_minutes: 0 }])
    expect(about().map((n) => n.title).at(-1)).toMatch(/était bien présente$/)
  })
})

describe('Alertes sur le téléphone', () => {
  it('s’activent, s’essaient, deviennent discrètes et s’arrêtent', async () => {
    const { registration, isSubscribed } = installPhone()
    const { user, container } = open('/parent/notifications')
    await user.click(await screen.findByRole('button', { name: 'Activer les alertes' }))
    await screen.findByText('Alertes activées sur cet appareil.')
    expect(devices()).toHaveLength(2)

    await user.click(screen.getByRole('link', { name: /Profil/ }))
    await screen.findByText('Alertes activées')
    expect(screen.getByText('Téléphone Android, activé le 4 janvier 2027')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
    await user.click(screen.getByRole('button', { name: 'Envoyer un essai' }))
    await screen.findByText('Un message d’essai vient d’être envoyé sur cet ordinateur.')
    expect(registration.showNotification).toHaveBeenCalledOnce()

    await user.click(screen.getByRole('radio', { name: /^Un message discret/ }))
    await waitFor(() => expect(devices()[0]!.discreet).toBe(true))
    await user.click(screen.getByRole('button', { name: /^Retirer Téléphone Android/ }))
    await waitFor(() => expect(devices()).toHaveLength(1))
    await user.click(screen.getByRole('button', { name: 'Désactiver' }))
    await screen.findByText('Alertes désactivées')
    expect(devices()).toHaveLength(0)
    expect(isSubscribed()).toBe(false)
  })

  it('explique quoi faire quand le téléphone refuse', async () => {
    installPhone('denied')
    const { user } = open('/parent/notifications')
    await user.click(await screen.findByRole('button', { name: 'Activer les alertes' }))
    expect(await screen.findByText(/^Les alertes sont bloquées/)).toBeInTheDocument()
    expect(devices()).toHaveLength(1)
  })

  it('s’arrêtent sur ce téléphone à la déconnexion', async () => {
    const { isSubscribed } = installPhone()
    const { user } = open('/parent/notifications')
    await user.click(await screen.findByRole('button', { name: 'Activer les alertes' }))
    await waitFor(() => expect(isSubscribed()).toBe(true))
    await user.click(screen.getByRole('button', { name: /déconnecter|déconnexion/i }))
    await waitFor(() => expect(isSubscribed()).toBe(false))
  })
})
