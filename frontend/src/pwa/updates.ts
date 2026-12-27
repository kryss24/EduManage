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

const ACTIVATION_TIMEOUT_MS = 2_000

/**
 * À l'ouverture, rien n'est encore saisi : une version déjà téléchargée s'applique tout de suite,
 * sauf si l'application est ouverte dans un autre onglet. Sinon l'ancienne resterait affichée tant
 * que personne ne touche « Recharger ».
 */
export async function applyWaitingUpdate(reload = () => window.location.reload()): Promise<void> {
  const container = navigator.serviceWorker
  const registration = await container?.getRegistration().catch(() => undefined)
  if (!registration?.waiting || !container.controller) return
  const { waiting } = registration
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      container.removeEventListener('controllerchange', apply)
      resolve()
    }, ACTIVATION_TIMEOUT_MS)
    // La promesse reste en attente : la page va se recharger
    const apply = () => {
      clearTimeout(timer)
      reload()
    }
    container.addEventListener('controllerchange', apply, { once: true })
    waiting.postMessage({ type: 'SKIP_WAITING_IF_ALONE' })
  })
}
