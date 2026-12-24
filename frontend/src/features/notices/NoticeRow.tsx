import type { SchoolNoticeDto, SchoolNoticeStatus } from '../../api/types/schoolNotices'
import { Button, StatusText } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'
import { RowAction } from '../settings/RowAction'
import { describeAudience } from './describeAudience'

interface NoticeRowProps {
  notice: SchoolNoticeDto
  isDirection: boolean
  isPublishing: boolean
  onPublish: () => void
  onReject: () => void
  onEdit: () => void
  onDelete: () => void
}

export function NoticeRow({
  notice,
  isDirection,
  isPublishing,
  onPublish,
  onReject,
  onEdit,
  onDelete,
}: NoticeRowProps) {
  const isPublished = notice.status === 'PUBLISHED'
  const details = [
    isDirection && (notice.author_name ?? 'Direction'),
    describeAudience(notice),
    formatDateFr(notice.published_at ?? notice.created_at),
    notice.visible_until &&
      (notice.is_expired
        ? `terminé le ${formatDateFr(notice.visible_until)}`
        : `affiché jusqu’au ${formatDateFr(notice.visible_until)}`),
  ].filter(Boolean)

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1 basis-72 space-y-1">
        <p className="text-sm break-words whitespace-pre-line">{notice.message}</p>
        <p className="text-xs text-[var(--color-text-muted)]">{details.join(' · ')}</p>
        {!isDirection && <NoticeStatus status={notice.status} />}
        {notice.rejection_reason && (
          <p className="text-sm break-words">
            <span className="font-medium">Motif du refus :</span> {notice.rejection_reason}
          </p>
        )}
        {notice.recipients_count === 0 && (
          <p className="text-xs text-[var(--color-danger)]">
            Aucun parent destinataire n’a de compte : personne ne verra ce mot.
          </p>
        )}
      </div>
      {(isDirection || !isPublished) && (
        <div className="flex flex-wrap items-center gap-x-4">
          {isDirection && !isPublished && (
            <Button
              size="sm"
              isLoading={isPublishing}
              aria-label={`Publier le mot : ${notice.message}`}
              onClick={onPublish}
            >
              Publier
            </Button>
          )}
          {isDirection && notice.status === 'PENDING' && (
            <RowAction aria-label={`Refuser le mot : ${notice.message}`} onClick={onReject}>
              Refuser
            </RowAction>
          )}
          <RowAction aria-label={`Modifier le mot : ${notice.message}`} onClick={onEdit}>
            Modifier
          </RowAction>
          <RowAction danger aria-label={`Supprimer le mot : ${notice.message}`} onClick={onDelete}>
            Supprimer
          </RowAction>
        </div>
      )}
    </li>
  )
}

function NoticeStatus({ status }: { status: SchoolNoticeStatus }) {
  if (status === 'PUBLISHED') return <StatusText tone="success">Publié</StatusText>
  if (status === 'REJECTED') return <StatusText tone="danger">Refusé</StatusText>
  return <StatusText tone="warning">En attente de validation</StatusText>
}
