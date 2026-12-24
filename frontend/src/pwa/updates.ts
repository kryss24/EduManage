const MIN_INTERVAL_MS = 60_000

const listeners = new Set<() => void>()
let lastCheck = 0

/** Prévient quand une version téléchargée attend d'être appliquée. */
export function subscribeUpdateReady(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Demande au serveur s'il existe une version plus récente. Rejette sans réseau. */
export async function checkForUpdate(): Promise<'found' | 'latest'> {
  const registration = await navigator.serviceWorker?.getRegistration()
  if (!registration) return 'latest'
  lastCheck = Date.now()
  await registration.update()
  if (registration.waiting) {
    // Déjà téléchargée : l'invite a pu être fermée avec « Plus tard »
    listeners.forEach((listener) => listener())
    return 'found'
  }
  return registration.installing ? 'found' : 'latest'
}

/**
 * Un téléphone garde l'application en veille au lieu de la rouvrir : sans cela, le navigateur ne
 * chercherait jamais de nouvelle version.
 */
export function watchForUpdates() {
  const check = () => {
    if (document.visibilityState !== 'visible' || Date.now() - lastCheck < MIN_INTERVAL_MS) return
    // Sans réseau, la recherche reprendra au prochain retour
    checkForUpdate().catch(() => {
      lastCheck = 0
    })
  }
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  return () => {
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('online', check)
  }
}
