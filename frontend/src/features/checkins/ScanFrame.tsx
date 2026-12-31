import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert, Button } from '../../components/ui'
import { useQrScanner, type CameraState } from './useQrScanner'

const CORNERS = [
  'top-6 left-6 border-t-2 border-l-2',
  'top-6 right-6 border-t-2 border-r-2',
  'bottom-6 left-6 border-b-2 border-l-2',
  'right-6 bottom-6 border-r-2 border-b-2',
]

const HELP: Record<CameraState, string> = {
  starting: 'Ouverture de la caméra...',
  ready: 'Placez le QR de la salle dans le cadre.',
  refused:
    'L’accès à la caméra est refusé. Autorisez-la pour ce site dans les réglages du navigateur, puis rouvrez cette page.',
  missing: 'La caméra ne s’ouvre pas sur cet appareil.',
}

interface Props {
  isSending: boolean
  error: Error | null
  onCode: (code: string) => void
  onRetry: () => void
}

export function ScanFrame({ isSending, error, onCode, onRetry }: Props) {
  const { video, state } = useQrScanner(!isSending && !error, onCode)
  const [showsHelp, setShowsHelp] = useState(false)
  if (error) {
    return (
      <div className="mt-6 space-y-3">
        <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
        <Button onClick={onRetry} className="w-full">
          Scanner à nouveau
        </Button>
      </div>
    )
  }
  const isBlocked = state === 'refused' || state === 'missing'
  return (
    <div className="mt-6 text-center text-sm">
      {!isBlocked && (
        <div className="relative mx-auto aspect-square w-full max-w-96 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[#0b1c30]">
          <video
            ref={video}
            muted
            playsInline
            aria-label="Image de la caméra"
            className="size-full object-cover"
          />
          {CORNERS.map((corner) => (
            <span key={corner} aria-hidden="true" className={`absolute size-8 border-white ${corner}`} />
          ))}
        </div>
      )}
      <p role="status" className="mt-4 text-base">
        {isSending ? 'Enregistrement de votre arrivée...' : HELP[state]}
      </p>
      {!isBlocked && (
        <p className="mt-4 text-[var(--color-text-muted)]">Le QR est affiché près de la porte.</p>
      )}
      {!isBlocked && (
        <button
          type="button"
          aria-expanded={showsHelp}
          onClick={() => setShowsHelp(!showsHelp)}
          className="text-action mt-1 text-[var(--color-primary)]"
        >
          La caméra ne marche pas ?
        </button>
      )}
      {(showsHelp || isBlocked) && (
        <p className="mt-1 text-[var(--color-text-muted)]">
          Prévenez la direction : elle peut noter votre arrivée.
        </p>
      )}
    </div>
  )
}
