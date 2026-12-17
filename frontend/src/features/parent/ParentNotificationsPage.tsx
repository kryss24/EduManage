import { getHumanErrorMessage } from '../../api/errors'
import { Alert, Badge, Button, Card, CardContent, EmptyState } from '../../components/ui'
import { formatDateTimeFr } from '../../utils/formatters'
import { useParentNotificationMutations, useParentNotificationsQuery } from './hooks'

export function ParentNotificationsPage() {
  const query = useParentNotificationsQuery()
  const { markRead, markAllRead } = useParentNotificationMutations()

  const notifications = query.data?.results ?? []
  const unreadCount = query.data?.unread_count ?? 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text)]">Notifications</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            {unreadCount > 0
              ? `${unreadCount} notification${unreadCount > 1 ? 's' : ''} non lue${unreadCount > 1 ? 's' : ''}`
              : 'Toutes les notifications sont lues'}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            isLoading={markAllRead.isPending}
            onClick={() => void markAllRead.mutateAsync()}
          >
            Tout marquer comme lu
          </Button>
        )}
      </div>

      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des notifications...
        </p>
      ) : notifications.length === 0 ? (
        <EmptyState
          title="Aucune notification"
          description="Vous serez averti ici lors de la publication de résultats ou d’échéances de pension."
        />
      ) : (
        <ul className="space-y-2.5">
          {notifications.map((notif) => (
            <li key={notif.id}>
              <Card
                className={
                  notif.is_read
                    ? ''
                    : 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/25'
                }
              >
                <CardContent className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2
                      className={`text-sm ${
                        notif.is_read
                          ? 'font-medium text-[var(--color-text)]'
                          : 'font-bold text-[var(--color-text)]'
                      }`}
                    >
                      {notif.title}
                    </h2>
                    {!notif.is_read && <Badge variant="success">Nouveau</Badge>}
                  </div>
                  <p
                    className={`text-xs ${
                      notif.is_read
                        ? 'text-[var(--color-text-muted)]'
                        : 'font-semibold text-[var(--color-text)]'
                    }`}
                  >
                    {notif.message}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      {formatDateTimeFr(notif.created_at)}
                    </span>
                    {!notif.is_read && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={markRead.isPending}
                        onClick={() => void markRead.mutateAsync(notif.id)}
                      >
                        Marquer comme lu
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
