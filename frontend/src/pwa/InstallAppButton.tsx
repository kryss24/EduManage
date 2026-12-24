import { useSyncExternalStore } from 'react'
import { canInstall, promptInstall, subscribeInstall } from './installPrompt'

/** Absent si l'application est déjà installée ou si le navigateur ne propose pas l'installation. */
export function InstallAppButton({ className = '' }: { className?: string }) {
  const isAvailable = useSyncExternalStore(subscribeInstall, canInstall)
  if (!isAvailable) return null
  return (
    <button type="button" className={className} onClick={() => void promptInstall()}>
      Installer l’application
    </button>
  )
}
