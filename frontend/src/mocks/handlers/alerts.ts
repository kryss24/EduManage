import { http, HttpResponse } from 'msw'
import type { AlertDeviceDto, AlertDeviceInput } from '../../api/types/alerts'
import { fingerprintOf } from '../../pwa/phoneAlerts'
import { applySimulation, mockDb } from '../db'
import type { MockUserRecord } from '../seed'
import { requireParentUser } from './parent/helpers'
import { notFound } from './timetable'

/** Clé publique d'essai : rien n'est jamais envoyé avec elle. */
const PUBLIC_KEY =
  'BNbxGYNMhEIi9zrneh7mqV4oUanjLUK3m-mYZBc62frMKrEoMk88r3Lk596T0ck9xlT-aok0fO1KXBLV4-XqxYM'

const describe = ({ user: _user, ...device }: AlertDeviceDto & { user: string }) => (
  void _user, device
)

function route(
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  run: (user: MockUserRecord, id: string, request: Request) => Response | Promise<Response>,
) {
  return http[method](`/api/parent/alerts/${path}`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error
    const id = String(params.id ?? '')
    const isMine = mockDb.alertDevices.some((d) => d.id === id && d.user === auth.user.id)
    return id && !isMine ? notFound() : run(auth.user, id, request)
  })
}

/** Aucun serveur d'envoi ici : l'essai s'affiche directement sur l'appareil. */
async function showTrial() {
  const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
  const registration = await container?.getRegistration()
  await registration?.showNotification('EduManage', {
    body: 'Essai : les alertes fonctionnent sur ce téléphone.',
    icon: '/icons/icon-192.png',
    tag: 'test',
    data: { url: '/parent/notifications' },
  })
}

export const alertsHandlers = [
  route('get', '', (user) =>
    HttpResponse.json({
      public_key: PUBLIC_KEY,
      devices: mockDb.alertDevices.filter((d) => d.user === user.id).map(describe),
    }),
  ),
  route('post', 'devices/', async (user, _id, request) => {
    const { endpoint } = (await request.json()) as AlertDeviceInput
    const fingerprint = await fingerprintOf(endpoint)
    const device = {
      id: crypto.randomUUID(),
      user: user.id,
      name: /Android/.test(navigator.userAgent) ? 'Téléphone Android' : 'Ordinateur',
      fingerprint,
      discreet: false,
      created_at: new Date().toISOString(),
    }
    mockDb.alertDevices = [
      device,
      ...mockDb.alertDevices.filter((d) => d.fingerprint !== fingerprint),
    ]
    return HttpResponse.json(describe(device), { status: 201 })
  }),
  route('patch', 'devices/:id/', async (_user, id, request) => {
    const device = mockDb.alertDevices.find((d) => d.id === id)!
    device.discreet = ((await request.json()) as { discreet: boolean }).discreet
    return HttpResponse.json(describe(device))
  }),
  route('delete', 'devices/:id/', (_user, id) => {
    mockDb.alertDevices = mockDb.alertDevices.filter((d) => d.id !== id)
    return new HttpResponse(null, { status: 204 })
  }),
  route('post', 'devices/:id/test/', async () => {
    await showTrial()
    return HttpResponse.json({ ok: true })
  }),
]
