import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentNotificationCategory } from '../../api/types/parent'
import { Alert, EmptyState } from '../../components/ui'
import { useParentNotificationMutations, useParentNotificationsQuery } from './hooks'
import { ParentSheet, SheetLoading, SheetTitle } from './ParentSheet'
import { SchoolFilter } from './SchoolFilter'
import { SchoolLabel } from './SchoolLabel'

const CATEGORY_LABELS: Record<ParentNotificationCategory, string> = {
  GRADES: 'Notes',
  PAYMENT: 'Pension',
  GENERAL: 'Vie de l’école',
}

function formatDay(iso: string): { day: string; month: string } {
  const date = new Date(iso)
  return {
    day: date.toLocaleDateString('fr-FR', { day: 'numeric' }),
    month: date.toLocaleDateString('fr-FR', { month: 'short' }),
  }
}

export function ParentNotificationsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const school = searchParams.get('school') ?? undefined
  const query = useParentNotificationsQuery(school)
  const { markRead, markAllRead } = useParentNotificationMutations()

  const notifications = query.data?.results ?? []
  const unreadBySchool = query.data?.unread_by_school ?? {}
  const unreadCount = (school ? unreadBySchool[school] : query.data?.unread_count) ?? 0
  const mutationError = markRead.error ?? markAllRead.error

  const selectSchool = (next: string | undefined) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        if (next) params.set('school', next)
        else params.delete('school')
        return params
      },
      { replace: true },
    )

  return (
    <ParentSheet>
      <SheetTitle
        note={
          query.data &&
          (unreadCount > 0
            ? `${unreadCount} notification${unreadCount > 1 ? 's' : ''} non lue${unreadCount > 1 ? 's' : ''}`
            : 'Toutes les notifications sont lues')
        }
      >
        Notifications
      </SheetTitle>
      {unreadCount > 0 && (
        <button
          type="button"
          disabled={markAllRead.isPending}
          onClick={() => markAllRead.mutate(school)}
          className="text-action min-h-10 text-sm text-[var(--color-action)]"
        >
          Tout marquer comme lu
        </button>
      )}
      <SchoolFilter selected={school} unreadBySchool={unreadBySchool} onSelect={selectSchool} />
      {mutationError && <Alert variant="danger">{getHumanErrorMessage(mutationError)}</Alert>}

      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <SheetLoading>Chargement des notifications...</SheetLoading>
      ) : notifications.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="Aucune notification pour le moment"
            description="L’école vous écrira ici pour les résultats, la pension et la vie de classe."
          />
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
          {notifications.map((notif) => {
            const { day, month } = formatDay(notif.created_at)
            return (
              <li key={notif.id} className="grid grid-cols-[3.25rem_1fr]">
                <time
                  dateTime={notif.created_at}
                  className="border-r border-[var(--color-accent)]/50 py-4 pr-2 text-center text-xs text-[var(--color-text-muted)]"
                >
                  <span className="block text-lg leading-tight font-bold text-[var(--color-brand-navy)]">
                    {day}
                  </span>
                  {month}
                  {!notif.is_read && (
                    <span
                      aria-hidden="true"
                      className="mx-auto mt-2 block h-2 w-2 rounded-full bg-[var(--color-accent)]"
                    />
                  )}
                </time>
                <div className="min-w-0 py-4 pl-3">
                  <SchoolLabel schoolId={notif.school} name={notif.school_name} />
                  <h2 className={`text-base ${notif.is_read ? 'font-medium' : 'font-bold'}`}>
                    {notif.link ? (
                      <Link
                        to={notif.link}
                        onClick={() => {
                          if (!notif.is_read) markRead.mutate(notif.id)
                        }}
                        className="underline decoration-[var(--color-ruling)] underline-offset-4 hover:decoration-current"
                      >
                        {notif.title}
                      </Link>
                    ) : (
                      notif.title
                    )}
                    {!notif.is_read && <span className="sr-only"> (non lue)</span>}
                  </h2>
                  <p
                    className={`mt-0.5 text-sm ${
                      notif.is_read ? 'text-[var(--color-text-muted)]' : ''
                    }`}
                  >
                    {notif.message}
                  </p>
                  <div className="mt-1 flex min-h-10 items-center justify-between gap-3">
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {CATEGORY_LABELS[notif.category]}
                    </span>
                    {notif.is_read ? (
                      <span className="font-cursive text-base text-[var(--color-primary)]">Vu</span>
                    ) : (
                      <button
                        type="button"
                        disabled={markRead.isPending}
                        onClick={() => markRead.mutate(notif.id)}
                        className="text-action min-h-10 text-sm text-[var(--color-action)]"
                      >
                        Marquer comme lu
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </ParentSheet>
  )
}
