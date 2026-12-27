import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth/AuthContext'
import { countPending } from '../offline/db'
import { useOfflineGrids } from '../offline/useOfflineGrids'
import { useBackToWork, useOpenSpaceMutation, useSpacesQuery } from './hooks'

const TABS = [
  { id: 'WORK', label: 'Travail' },
  { id: 'PARENT', label: 'Parent' },
] as const

/** Deux onglets de cahier au plus : celui qui est ouvert tient à la page, l'autre dit ce qui y attend. */
export function SpaceTabs({
  className = '',
  onSwitched,
}: {
  className?: string
  onSwitched?: () => void
}) {
  const { spaces, openedSpace } = useAuth()
  const { data } = useSpacesQuery()
  const toSend = useOfflineGrids().reduce((sum, grid) => sum + countPending(grid), 0)
  const openParent = useOpenSpaceMutation()
  const openWork = useBackToWork()
  const isParent = spaces.includes('PARENT')
  if (!openedSpace || !isParent || spaces.length < 2) return null

  const current = openedSpace === 'PARENT' ? 'PARENT' : 'WORK'
  const isPending = openParent.isPending || openWork.isPending
  const error = openParent.error ?? openWork.error
  const change = (id: 'WORK' | 'PARENT') =>
    id === 'PARENT'
      ? openParent.mutate({ space: 'PARENT', school: null }, { onSuccess: onSwitched })
      : openWork.mutate(undefined, { onSuccess: onSwitched })

  const unread = data?.parent?.unread_count ?? 0
  const waiting = {
    PARENT: unread > 0 ? `${unread} non lu${unread > 1 ? 's' : ''}` : null,
    WORK: toSend > 0 ? `${toSend} à envoyer` : null,
  }

  return (
    <div className={`shrink-0 ${className}`}>
      <div
        role="group"
        aria-label="Vos espaces"
        className="mb-2 grid grid-cols-2 gap-2 border-b border-[#a9b8cf]"
      >
        {TABS.map(({ id, label }) =>
          id === current ? (
            <p
              key={id}
              aria-current="true"
              className="-mb-px flex min-h-12 items-center justify-center rounded-t-lg border border-b-0 border-[#a9b8cf] bg-[var(--color-surface)] px-2 text-sm font-bold text-[var(--color-brand-navy)]"
            >
              {label}
            </p>
          ) : (
            <button
              key={id}
              type="button"
              disabled={isPending}
              onClick={() => change(id)}
              className="flex min-h-12 flex-col items-center justify-center rounded-t-lg border border-b-0 border-[var(--color-border)] bg-[#eff4ff] px-2 text-sm text-[var(--color-text)] hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-primary)]"
            >
              {label}
              {waiting[id] && (
                <span className="text-xs leading-4 text-[#853300]">{waiting[id]}</span>
              )}
            </button>
          ),
        )}
      </div>
      {error && (
        <p role="alert" className="mb-2 text-xs text-[var(--color-danger)]">
          Cet espace n’a pas pu s’ouvrir. {getHumanErrorMessage(error)}
        </p>
      )}
    </div>
  )
}
