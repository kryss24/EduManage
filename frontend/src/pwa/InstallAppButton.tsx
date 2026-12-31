import { useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Button, Modal } from '../components/ui'
import { getInstallDevice, type InstallDevice } from './installDevice'
import { isInstalled, promptInstall, subscribeInstall } from './installPrompt'
import { UpdateAppButton } from './UpdateAppButton'

const STEPS: Record<InstallDevice, { intro: string; steps: string[] }> = {
  ios: {
    intro: 'Sur iPhone et iPad, l’installation se fait depuis Safari.',
    steps: [
      'Ouvrez cette page dans Safari.',
      'Touchez le bouton Partager (un carré avec une flèche vers le haut).',
      'Choisissez « Sur l’écran d’accueil », puis « Ajouter ».',
    ],
  },
  android: {
    intro: 'Sur Android, l’installation se fait depuis Chrome.',
    steps: [
      'Ouvrez cette page dans Chrome.',
      'Touchez le menu ⋮ en haut à droite.',
      'Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
    ],
  },
  desktop: {
    intro: 'Sur ordinateur, l’installation se fait depuis Chrome ou Edge.',
    steps: [
      'Ouvrez cette page dans Chrome ou Edge.',
      'Cliquez sur l’icône d’installation, à droite de la barre d’adresse.',
      'Confirmez avec « Installer ».',
    ],
  },
}

/** Une fois l'application installée, laisse la place à la recherche de mise à jour. */
export function InstallAppButton({ className = '' }: { className?: string }) {
  const installed = useSyncExternalStore(subscribeInstall, isInstalled)
  const [helpOpen, setHelpOpen] = useState(false)
  if (installed) return <UpdateAppButton className={className} />

  const { intro, steps } = STEPS[getInstallDevice()]
  const handleClick = async () => {
    if (!(await promptInstall())) setHelpOpen(true)
  }

  return (
    <>
      <button type="button" className={className} onClick={() => void handleClick()}>
        Installer l’application
      </button>
      {createPortal(
        <Modal isOpen={helpOpen} onClose={() => setHelpOpen(false)} title="Installer EduManage">
          <p className="text-sm">{intro}</p>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-[var(--color-text-muted)]">
            Si l’application est déjà installée, ouvrez-la depuis son icône.
          </p>
          <div className="mt-4 flex justify-end">
            <Button onClick={() => setHelpOpen(false)}>J’ai compris</Button>
          </div>
        </Modal>,
        document.body,
      )}
    </>
  )
}
