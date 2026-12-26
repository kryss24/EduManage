import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentChildDto } from '../../api/types/parent'
import { Alert } from '../../components/ui'
import { useParentNotificationsQuery } from './hooks'
import { LINK_CLASS } from './linkClass'
import { SheetSection, SheetLoading } from './ParentSheet'

/** Notifications non lues : celles de l'enfant affiché et celles de son école. */
export function SchoolNotes({ child }: { child: ParentChildDto }) {
  const query = useParentNotificationsQuery()
  const unread = (query.data?.results ?? []).filter(
    (n) =>
      !n.is_read &&
      n.school === child.school &&
      (n.student_id === null || n.student_id === child.student_id),
  )

  return (
    <SheetSection
      title="Notifications"
      action={
        <Link
          to={`/parent/notifications?child=${encodeURIComponent(child.student_id)}`}
          className={LINK_CLASS}
        >
          Toutes les notifications
        </Link>
      }
    >
      {query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : query.isLoading ? (
        <SheetLoading>Chargement des notifications...</SheetLoading>
      ) : unread.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">Rien de nouveau, tout est lu.</p>
      ) : (
        <ul className="divide-y divide-[var(--color-ruling)]">
          {unread.slice(0, 2).map((n) => (
            <li key={n.id} className="py-2.5 first:pt-0">
              <p className="text-sm font-bold">{n.title}</p>
              <p className="text-sm">{n.message}</p>
            </li>
          ))}
        </ul>
      )}
    </SheetSection>
  )
}
