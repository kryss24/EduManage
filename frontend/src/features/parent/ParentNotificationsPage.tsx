import { useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert, EmptyState } from '../../components/ui'
import { AlertsPrompt } from './AlertsPrompt'
import { useParentNotificationMutations, useParentNotificationsQuery } from './hooks'
import { NotificationLine } from './NotificationLine'
import { ParentSheet, SheetLoading, SheetTitle } from './ParentSheet'
import { SchoolFilter } from './SchoolFilter'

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
      <SheetTitle>Notifications</SheetTitle>
      {query.data && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
          <p className="text-[var(--color-text-muted)]">
            {unreadCount > 0
              ? `${unreadCount} notification${unreadCount > 1 ? 's' : ''} non lue${unreadCount > 1 ? 's' : ''}`
              : 'Toutes les notifications sont lues'}
          </p>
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
        </div>
      )}
      <AlertsPrompt />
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
          {notifications.map((notif) => (
            <NotificationLine
              key={notif.id}
              notif={notif}
              isPending={markRead.isPending}
              onRead={() => markRead.mutate(notif.id)}
            />
          ))}
        </ul>
      )}
    </ParentSheet>
  )
}
