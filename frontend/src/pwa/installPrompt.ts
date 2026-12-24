interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

let pending: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function setPending(event: BeforeInstallPromptEvent | null) {
  pending = event
  listeners.forEach((listener) => listener())
}

// L'événement arrive souvent avant la connexion : on le garde pour le menu
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  setPending(event as BeforeInstallPromptEvent)
})
window.addEventListener('appinstalled', () => setPending(null))

export function subscribeInstall(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const canInstall = () => pending !== null

export async function promptInstall() {
  const event = pending
  // Le navigateur n'accepte qu'un seul appel par événement
  setPending(null)
  await event?.prompt()
}
