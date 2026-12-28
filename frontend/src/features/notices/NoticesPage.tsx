import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SchoolNoticeDto, SchoolNoticeStatus } from '../../api/types/schoolNotices'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Button, DividerTabs, PaginationBar } from '../../components/ui'
import { useSchoolNoticeMutations, useSchoolNoticesQuery } from './hooks'
import { NoticeForm } from './NoticeForm'
import { RejectModal, DeleteModal } from './NoticeModals'
import { NoticeRow } from './NoticeRow'

/** Taille d'une page du serveur. */
const PAGE_SIZE = 20

const EMPTY: Record<SchoolNoticeStatus, string> = {
  PENDING: 'Aucun mot à valider.',
  PUBLISHED: 'Aucun mot publié pour le moment.',
  REJECTED: 'Aucun mot refusé.',
}

/** L'enseignant propose ses mots ; la direction les relit, les publie ou les refuse. */
export function NoticesPage() {
  const { permissions, effectiveSchoolId } = useAuth()
  const isDirection = hasFeatureAccess(permissions, 'communications', 'A')
  const { publishNotice } = useSchoolNoticeMutations()
  const [chosenTab, setChosenTab] = useState<SchoolNoticeStatus | null>(null)
  const [editing, setEditing] = useState<SchoolNoticeDto | 'new' | null>(null)
  const [toReject, setToReject] = useState<SchoolNoticeDto | null>(null)
  const [toDelete, setToDelete] = useState<SchoolNoticeDto | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const [page, setPage] = useState(1)
  const pendingQuery = useSchoolNoticesQuery(undefined, { status: 'PENDING' })
  const pending = pendingQuery.data?.count ?? 0
  const tab = chosenTab ?? (pending > 0 ? 'PENDING' : 'PUBLISHED')
  const query = useSchoolNoticesQuery(undefined, {
    // L'onglet dépend du nombre de mots à valider : la direction attend cette réponse
    status: isDirection ? tab : undefined,
    page,
  })
  const notices = query.data?.results ?? []
  // Le dernier mot d'une page vient d'être traité : revenir à la précédente
  if (query.isError && page > 1) setPage(page - 1)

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

  const renderList = (empty: string) =>
    query.isLoading ? (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des mots...
      </p>
    ) : query.isError ? (
      <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
    ) : notices.length === 0 ? (
      <p className="py-2 text-sm text-[var(--color-text-muted)]">{empty}</p>
    ) : (
      <>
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
        {(query.data?.count ?? 0) > PAGE_SIZE && (
          <PaginationBar
          page={page}
          totalCount={query.data?.count ?? 0}
          pageSize={PAGE_SIZE}
          hasNext={Boolean(query.data?.next)}
          hasPrevious={Boolean(query.data?.previous)}
          onPageChange={setPage}
        />
        )}
      </>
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
          onChange={(next) => {
            setChosenTab(next)
            setPage(1)
          }}
          tabs={[
            { id: 'PENDING', label: pending > 0 ? `À valider (${pending})` : 'À valider' },
            { id: 'PUBLISHED', label: 'Publiés' },
            { id: 'REJECTED', label: 'Refusés' },
          ]}
        >
          {renderList(EMPTY[tab])}
        </DividerTabs>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:p-6">
          {renderList('Vous n’avez pas encore écrit de mot.')}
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
