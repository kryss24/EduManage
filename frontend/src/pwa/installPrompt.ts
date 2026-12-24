interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

let pending: BeforeInstallPromptEvent | null = null
let installed =
  window.matchMedia?.('(display-mode: standalone)').matches ||
  // Ancien indicateur de Safari sur iPhone
  (navigator as { standalone?: boolean }).standalone === true
const listeners = new Set<() => void>()

const notify = () => listeners.forEach((listener) => listener())

// L'événement arrive souvent avant la connexion : on le garde jusqu'au clic
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  pending = event as BeforeInstallPromptEvent
})
window.addEventListener('appinstalled', () => {
  pending = null
  installed = true
  notify()
})

export function subscribeInstall(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const isInstalled = () => installed

/** `false` si le navigateur ne permet pas l'installation directe. */
export async function promptInstall(): Promise<boolean> {
  if (!pending) return false
  const event = pending
  // Le navigateur n'accepte qu'un seul appel par événement
  pending = null
  await event.prompt()
  return true
}

export type InstallDevice = 'ios' | 'android' | 'desktop'

export function getInstallDevice(): InstallDevice {
  const { userAgent, maxTouchPoints } = navigator
  // Un iPad récent se présente comme un Mac, mais il est tactile
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return 'ios'
  }
  return /Android/.test(userAgent) ? 'android' : 'desktop'
}
