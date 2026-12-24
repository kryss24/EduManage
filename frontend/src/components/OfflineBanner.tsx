import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(subscribe, () => navigator.onLine)

  return (
    <div role="status">
      {!isOnline && (
        <p className="border-b border-[var(--color-accent)] bg-orange-50 px-4 py-2 text-center text-sm text-[var(--color-text)]">
          <strong>Hors connexion.</strong> Gardez cette page ouverte et enregistrez au retour du
          réseau.
        </p>
      )}
    </div>
  )
}
