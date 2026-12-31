import type { AlertDeviceInput } from '../api/types/alerts'
import { getInstallDevice } from './installDevice'

export class AlertsRefusedError extends Error {}

export type AlertSupport = 'ready' | 'to-install' | 'blocked' | 'unsupported'

/** Sur iPhone, les alertes n'existent que dans l'application installée. */
export function alertSupport(): AlertSupport {
  if (!('PushManager' in window) || !('Notification' in window) || !navigator.serviceWorker) {
    return getInstallDevice() === 'ios' ? 'to-install' : 'unsupported'
  }
  return Notification.permission === 'denied' ? 'blocked' : 'ready'
}

async function currentSubscription() {
  const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
  const registration = await container?.getRegistration()
  return (await registration?.pushManager?.getSubscription()) ?? null
}

/** Même calcul que le serveur, qui ne renvoie jamais l'adresse d'envoi. */
export async function fingerprintOf(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Empreinte de cet appareil, ou `null` s'il n'a pas d'alertes. */
export async function thisPhone(): Promise<string | null> {
  const subscription = await currentSubscription().catch(() => null)
  return subscription && fingerprintOf(subscription.endpoint)
}

const decode = (key: string) =>
  Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

/** Demande l'accord au téléphone, puis une adresse d'envoi à son navigateur. */
export async function startPhoneAlerts(publicKey: string): Promise<AlertDeviceInput> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new AlertsRefusedError('Le téléphone a refusé les alertes.')
  }
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) throw new Error('Application pas encore prête.')
  // Une ancienne adresse a peut-être été créée avec une autre clé
  await (await registration.pushManager.getSubscription())?.unsubscribe()
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decode(publicKey),
  })
  const { endpoint, keys } = subscription.toJSON()
  return { endpoint: endpoint!, p256dh: keys!.p256dh!, auth: keys!.auth! }
}

/** L'adresse d'envoi cesse d'exister : le serveur l'oublie à son prochain message. */
export async function stopPhoneAlerts(): Promise<void> {
  await (await currentSubscription())?.unsubscribe()
}
