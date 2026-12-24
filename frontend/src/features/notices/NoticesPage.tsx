import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SchoolNoticeDto, SchoolNoticeStatus } from '../../api/types/schoolNotices'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Button, DividerTabs, Modal, StatusText } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'
import { RowAction } from '../settings/RowAction'
import { FIELD_CLASS } from '../settings/SettingFields'
import { useSchoolNoticeMutations, useSchoolNoticesQuery } from './hooks'
import { NoticeForm } from './NoticeForm'

const EMPTY: Record<SchoolNoticeStatus, string> = {
  PENDING: 'Aucun mot à valider.',
  PUBLISHED: 'Aucun mot publié pour le moment.',
  REJECTED: 'Aucun mot refusé.',
}

function describeAudience(notice: SchoolNoticeDto) {
  if (notice.student_name) return `Parents de ${notice.student_name}, ${notice.classroom_name}`
  return notice.classroom_name ? `Classe ${notice.classroom_name}` : 'Toute l’école'
}

/** L'enseignant propose ses mots ; la direction les relit, les publie ou les refuse. */
export function NoticesPage() {
  const { permissions, effectiveSchoolId } = useAuth()
  const isDirection = hasFeatureAccess(permissions, 'communications', 'A')
  const query = useSchoolNoticesQuery()
  const { publishNotice } = useSchoolNoticeMutations()
  const [chosenTab, setChosenTab] = useState<SchoolNoticeStatus | null>(null)
  const [editing, setEditing] = useState<SchoolNoticeDto | 'new' | null>(null)
  const [toReject, setToReject] = useState<SchoolNoticeDto | null>(null)
  const [toDelete, setToDelete] = useState<SchoolNoticeDto | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const all = query.data?.results ?? []
  const count = (status: SchoolNoticeStatus) => all.filter((n) => n.status === status).length
  const pending = count('PENDING')
  const tab = chosenTab ?? (pending > 0 ? 'PENDING' : 'PUBLISHED')

  const handlePublish = async (notice: SchoolNoticeDto) => {
    setFeedback(null)
    // Reste sur l'onglet en cours, même quand le dernier mot vient d'être traité
    setChosenTab(tab)
    try {
      await publishNotice.mutateAsync(notice)
      setFeedback('Mot publié. Les parents concernés le voient dès maintenant.')
    } catch {
      // L'erreur est affichée par la page
    }
  }

  const renderList = (notices: SchoolNoticeDto[], empty: string) =>
    query.isLoading ? (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des mots...
      </p>
    ) : query.isError ? (
      <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
    ) : notices.length === 0 ? (
      <p className="py-2 text-sm text-[var(--color-text-muted)]">{empty}</p>
    ) : (
      <ul className="divide-y divide-[var(--color-ruling)]">
        {notices.map((notice) => (
          <NoticeRow
            key={notice.id}
            notice={notice}
            isDirection={isDirection}
            isPublishing={publishNotice.isPending && publishNotice.variables?.id === notice.id}
            onPublish={() => void handlePublish(notice)}
            onReject={() => {
              setFeedback(null)
              setChosenTab(tab)
              setToReject(notice)
            }}
            onEdit={() => setEditing(notice)}
            onDelete={() => setToDelete(notice)}
          />
        ))}
      </ul>
    )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">Mots aux parents</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isDirection
              ? 'Les mots des enseignants attendent votre accord avant de partir.'
              : 'La direction relit chaque mot avant de l’envoyer aux parents.'}
          </p>
        </div>
        {effectiveSchoolId && <Button onClick={() => setEditing('new')}>Écrire un mot</Button>}
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}
      {publishNotice.isError && (
        <Alert variant="danger">{getHumanErrorMessage(publishNotice.error)}</Alert>
      )}

      {!effectiveSchoolId ? (
        <Alert variant="info">Choisissez une école en haut de la page pour voir ses mots.</Alert>
      ) : isDirection ? (
        <DividerTabs
          label="Mots aux parents"
          active={tab}
          onChange={setChosenTab}
          tabs={[
            { id: 'PENDING', label: pending > 0 ? `À valider (${pending})` : 'À valider' },
            { id: 'PUBLISHED', label: 'Publiés' },
            { id: 'REJECTED', label: 'Refusés' },
          ]}
        >
          {renderList(
            all.filter((n) => n.status === tab),
            EMPTY[tab],
          )}
        </DividerTabs>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:p-6">
          {renderList(all, 'Vous n’avez pas encore écrit de mot.')}
        </div>
      )}

      {editing && (
        <NoticeForm
          notice={editing === 'new' ? null : editing}
          isDirection={isDirection}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null)
            setFeedback(
              saved.status === 'PENDING' && !isDirection
                ? 'Mot envoyé à la direction. Les parents le verront après son accord.'
                : 'Mot enregistré.',
            )
          }}
        />
      )}
      {toReject && (
        <RejectModal
          notice={toReject}
          onClose={() => setToReject(null)}
          onDone={() => {
            setToReject(null)
            setFeedback('Mot refusé. L’enseignant voit votre motif et peut le corriger.')
          }}
        />
      )}
      {toDelete && <DeleteModal notice={toDelete} onClose={() => setToDelete(null)} />}
    </div>
  )
}

interface NoticeRowProps {
  notice: SchoolNoticeDto
  isDirection: boolean
  isPublishing: boolean
  onPublish: () => void
  onReject: () => void
  onEdit: () => void
  onDelete: () => void
}

function NoticeRow({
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

function RejectModal({
  notice,
  onClose,
  onDone,
}: {
  notice: SchoolNoticeDto
  onClose: () => void
  onDone: () => void
}) {
  const { rejectNotice } = useSchoolNoticeMutations()
  const [reason, setReason] = useState('')

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      await rejectNotice.mutateAsync({ notice, reason: reason.trim() })
      onDone()
    } catch {
      // L'erreur est affichée dans la fenêtre
    }
  }

  return (
    <Modal isOpen onClose={onClose} title="Refuser ce mot">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        {rejectNotice.isError && (
          <Alert variant="danger">{getHumanErrorMessage(rejectNotice.error)}</Alert>
        )}
        <p className="text-sm break-words">« {notice.message} »</p>
        <div>
          <label htmlFor="reject-reason" className="mb-1 block text-sm font-medium">
            Motif pour l’enseignant
          </label>
          <textarea
            id="reject-reason"
            rows={3}
            required
            maxLength={200}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={FIELD_CLASS}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" variant="danger" isLoading={rejectNotice.isPending}>
            Refuser
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function DeleteModal({ notice, onClose }: { notice: SchoolNoticeDto; onClose: () => void }) {
  const { deleteNotice } = useSchoolNoticeMutations()

  const handleDelete = async () => {
    try {
      await deleteNotice.mutateAsync(notice.id)
      onClose()
    } catch {
      // L'erreur est affichée dans la fenêtre
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Supprimer ce mot"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="danger"
            isLoading={deleteNotice.isPending}
            onClick={() => void handleDelete()}
          >
            Supprimer
          </Button>
        </>
      }
    >
      {deleteNotice.isError && (
        <Alert variant="danger">{getHumanErrorMessage(deleteNotice.error)}</Alert>
      )}
      <p className="text-sm break-words">« {notice.message} »</p>
      {notice.status === 'PUBLISHED' && (
        <p className="mt-2 text-sm">Les parents ne le verront plus.</p>
      )}
    </Modal>
  )
}
