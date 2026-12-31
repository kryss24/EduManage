import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button } from '../../components/ui'
import { getInstallDevice } from '../../pwa/installDevice'
import { alertSupport } from '../../pwa/phoneAlerts'
import { alertErrorMessage, useAlerts } from './alertsHooks'
import { useParentSchools } from './schools'

/** Jusqu'à la prochaine ouverture de l'application : rien n'est gardé sur le téléphone. */
let isPostponed = false

/** Propose les alertes tant que cet appareil n'en a pas. */
export function AlertsPrompt() {
  const { schools } = useParentSchools()
  const { query, start } = useAlerts()
  const [isHidden, setIsHidden] = useState(isPostponed)
  const [isDone, setIsDone] = useState(false)
  const support = alertSupport()
  const { publicKey, phone } = query.data ?? {}

  if (isDone) {
    return (
      <p role="status" className="mt-3 text-sm font-medium text-[var(--color-success)]">
        Alertes activées sur cet appareil.
      </p>
    )
  }
  const isOffered = support === 'ready' || support === 'to-install'
  if (isHidden || !publicKey || phone || !isOffered || !schools.some((s) => s.can_message)) {
    return null
  }
  const here = getInstallDevice() === 'desktop' ? 'cet ordinateur' : 'ce téléphone'
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-primary-light)]/50 p-4">
      <p className="text-sm">
        Recevez ces messages sur {here}, même quand EduManage est fermé.
      </p>
      {start.isError && <Alert variant="danger">{alertErrorMessage(start.error)}</Alert>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {support === 'ready' ? (
          <Button
            isLoading={start.isPending}
            onClick={() => start.mutate(publicKey, { onSuccess: () => setIsDone(true) })}
          >
            Activer les alertes
          </Button>
        ) : (
          <Link
            to="/parent/profile#alertes"
            className="inline-flex min-h-10 items-center rounded-lg bg-[var(--color-primary)] px-4 text-sm font-semibold text-white"
          >
            Activer les alertes
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            isPostponed = true
            setIsHidden(true)
          }}
          className="text-action min-h-10 text-sm text-[var(--color-action)]"
        >
          Plus tard
        </button>
      </div>
    </div>
  )
}
