import { useState } from 'react'
import { checkForUpdate } from './updates'

const LABELS = {
  idle: 'Rechercher une mise à jour',
  checking: 'Recherche en cours...',
  found: 'Nouvelle version trouvée',
  latest: 'Vous avez la dernière version',
  error: 'Échec : vérifiez le réseau et réessayez',
}

/** Prend la place du bouton d'installation une fois l'application installée. */
export function UpdateAppButton({ className = '' }: { className?: string }) {
  const [state, setState] = useState<keyof typeof LABELS>('idle')

  const handleClick = async () => {
    setState('checking')
    try {
      setState(await checkForUpdate())
    } catch {
      setState('error')
    }
  }

  return (
    <button
      type="button"
      className={className}
      disabled={state === 'checking'}
      onClick={() => void handleClick()}
    >
      <span aria-live="polite">{LABELS[state]}</span>
    </button>
  )
}
