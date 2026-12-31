import { Link } from 'react-router-dom'
import type { ParentNotificationCategory, ParentNotificationDto } from '../../api/types/parent'
import { SchoolLabel } from './SchoolLabel'

const CATEGORY_LABELS: Record<ParentNotificationCategory, string> = {
  GRADES: 'Notes',
  PAYMENT: 'Pension',
  GENERAL: 'Vie de l’école',
  ATTENDANCE: 'Absences',
}

interface Props {
  notif: ParentNotificationDto
  isPending: boolean
  onRead: () => void
}

export function NotificationLine({ notif, isPending, onRead }: Props) {
  const { title, message, category, link, is_read: isRead } = notif
  const date = new Date(notif.created_at)
  const read = () => {
    if (!isRead) onRead()
  }
  // Une absence se traite par ses boutons ; le titre des autres messages ouvre leur page
  const isAbsence = category === 'ATTENDANCE' && link !== ''
  return (
    <li className="grid grid-cols-[3.25rem_1fr]">
      <time
        dateTime={notif.created_at}
        className="border-r border-[var(--color-accent)]/50 py-4 pr-2 text-center text-xs text-[var(--color-text-muted)]"
      >
        <span className="block text-lg leading-tight font-bold text-[var(--color-brand-navy)]">
          {date.toLocaleDateString('fr-FR', { day: 'numeric' })}
        </span>
        {date.toLocaleDateString('fr-FR', { month: 'short' })}
        {!isRead && (
          <span
            aria-hidden="true"
            className="mx-auto mt-2 block h-2 w-2 rounded-full bg-[var(--color-accent)]"
          />
        )}
      </time>
      <div className="min-w-0 py-4 pl-3">
        <SchoolLabel schoolId={notif.school} name={notif.school_name} />
        <h2 className={`text-base ${isRead ? 'font-medium' : 'font-bold'}`}>
          {link && !isAbsence ? (
            <Link
              to={link}
              onClick={read}
              className="underline decoration-[var(--color-ruling)] underline-offset-4 hover:decoration-current"
            >
              {title}
            </Link>
          ) : (
            title
          )}
          {!isRead && <span className="sr-only"> (non lue)</span>}
        </h2>
        <p className={`mt-0.5 text-sm ${isRead ? 'text-[var(--color-text-muted)]' : ''}`}>
          {message}
        </p>
        <div className="mt-1 flex min-h-10 items-center justify-between gap-3">
          {isAbsence ? (
            <AbsenceLinks title={title} link={link} isRead={isRead} onOpen={read} />
          ) : (
            <span className="text-xs text-[var(--color-text-muted)]">
              {CATEGORY_LABELS[category]}
            </span>
          )}
          {isRead ? (
            <span className="font-cursive text-base text-[var(--color-primary)]">Vu</span>
          ) : (
            !isAbsence && (
              <button
                type="button"
                disabled={isPending}
                onClick={onRead}
                className="text-action min-h-10 text-sm text-[var(--color-action)]"
              >
                Marquer comme lu
              </button>
            )
          )}
        </div>
      </div>
    </li>
  )
}

interface AbsenceLinksProps {
  title: string
  link: string
  isRead: boolean
  onOpen: () => void
}

/** `&reason=` dans le lien : l'école attend un motif pour ce jour. */
function AbsenceLinks({ title, link, isRead, onOpen }: AbsenceLinksProps) {
  const [path, query] = link.split('?')
  const params = new URLSearchParams(query)
  const asksReason = params.has('reason')
  params.delete('reason')
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-2 py-1.5">
      {asksReason && !isRead && (
        <Link
          to={link}
          onClick={onOpen}
          aria-label={`Envoyer un motif, ${title}`}
          className="inline-flex min-h-10 items-center rounded-lg bg-[var(--color-primary)] px-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
        >
          Envoyer un motif
        </Link>
      )}
      <Link
        to={`${path}?${params}`}
        onClick={onOpen}
        aria-label={`Voir ses absences, ${title}`}
        className="text-action min-h-10 text-sm text-[var(--color-action)]"
      >
        Voir ses absences
      </Link>
    </span>
  )
}
