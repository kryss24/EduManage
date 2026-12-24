import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '../components/ui'
import { subscribeUpdateReady, watchForUpdates } from './updates'

/** Jamais de rechargement automatique : une saisie est peut-être en cours. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => watchForUpdates(), [])
  useEffect(() => subscribeUpdateReady(() => setNeedRefresh(true)), [setNeedRefresh])

  const applyUpdate = () => {
    // Le module PWA ne recharge pas si l'application est restée ouverte depuis sa première visite
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
      once: true,
    })
    void updateServiceWorker(true)
  }

  return (
    <div aria-live="polite">
      {needRefresh && (
        <div className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm shadow-lg">
          <p>Nouvelle version disponible.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
              Plus tard
            </Button>
            <Button size="sm" onClick={applyUpdate}>
              Recharger
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
