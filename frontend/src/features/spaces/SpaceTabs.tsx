import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth/AuthContext'
import type { SpaceRole } from '../../types/auth'
import { countPending } from '../offline/db'
import { useOfflineGrids } from '../offline/useOfflineGrids'
import { useOpenSpaceMutation, useSpacesQuery } from './hooks'

const TABS: { space: SpaceRole; label: string }[] = [
  { space: 'TEACHER', label: 'Enseignant' },
  { space: 'PARENT', label: 'Parent' },
]

/** Onglets de cahier : l'espace ouvert tient à la page, l'autre dit ce qui y attend. */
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
  const open = useOpenSpaceMutation()
  if (spaces.length < 2 || !openedSpace) return null

  const unread = data?.parent?.unread_count ?? 0
  const waiting = {
    PARENT: unread > 0 ? `${unread} non lu${unread > 1 ? 's' : ''}` : null,
    TEACHER: toSend > 0 ? `${toSend} à envoyer` : null,
  }

  return (
    <div className={`shrink-0 ${className}`}>
      <div
        role="group"
        aria-label="Vos espaces"
        className="mb-2 grid grid-cols-2 gap-2 border-b border-[#a9b8cf]"
      >
        {TABS.map(({ space, label }) =>
          space === openedSpace ? (
            <p
              key={space}
              aria-current="true"
              className="-mb-px flex min-h-12 items-center justify-center rounded-t-lg border border-b-0 border-[#a9b8cf] bg-[var(--color-surface)] px-2 text-sm font-bold text-[var(--color-brand-navy)]"
            >
              {label}
            </p>
          ) : (
            <button
              key={space}
              type="button"
              disabled={open.isPending}
              onClick={() => open.mutate(space, { onSuccess: onSwitched })}
              className="flex min-h-12 flex-col items-center justify-center rounded-t-lg border border-b-0 border-[var(--color-border)] bg-[#eff4ff] px-2 text-sm text-[var(--color-text)] hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-primary)]"
            >
              {label}
              {waiting[space] && (
                <span className="text-xs leading-4 text-[#853300]">{waiting[space]}</span>
              )}
            </button>
          ),
        )}
      </div>
      {open.isError && (
        <p role="alert" className="mb-2 text-xs text-[var(--color-danger)]">
          Cet espace n’a pas pu s’ouvrir. {getHumanErrorMessage(open.error)}
        </p>
      )}
    </div>
  )
}
