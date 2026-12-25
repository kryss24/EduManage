import { getHumanErrorMessage } from '../../api/errors'
import { Alert } from '../../components/ui'
import { useSupportThreadQuery } from './hooks'
import { SchoolReplyForm } from './SchoolReplyForm'
import { SupportAgreements, SupportMessages } from './SupportExchange'

/** La demande ouverte, sur sa feuille à marge orange. */
export function SupportThreadPanel({
  requestId,
  onBack,
  onBeforeWrite,
}: {
  requestId: string
  onBack: () => void
  onBeforeWrite: () => void
}) {
  const query = useSupportThreadQuery('school', requestId)
  const thread = query.data

  return (
    <div>
      <div className="lg:hidden">
        <button
          type="button"
          onClick={onBack}
          className="text-action min-h-10 text-sm text-[var(--color-action)]"
        >
          ← Toutes les demandes
        </button>
      </div>
      {thread ? (
        <>
          <div className="border-b border-[var(--color-ruling)] pb-3">
            <h2 className="text-lg font-semibold break-words text-[var(--color-brand-navy)]">
              {thread.subject}
            </h2>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-[var(--color-text-muted)]">
              <span>{thread.parent_name}</span>
              {thread.parent_phone && (
                <a
                  href={`tel:${thread.parent_phone.replace(/ /g, '')}`}
                  className="py-1 text-[var(--color-action)] underline"
                >
                  {thread.parent_phone}
                </a>
              )}
              {thread.student_name && <span>pour {thread.student_name}</span>}
            </p>
          </div>
          <SupportMessages thread={thread} side="school" />
          <SupportAgreements thread={thread} side="school" />
          {thread.status === 'RESOLVED' ? (
            <p className="mt-4 text-sm text-[var(--color-text-muted)]">
              Cette demande est réglée pour l’école et pour le parent.
            </p>
          ) : (
            <SchoolReplyForm key={thread.id} thread={thread} onBeforeWrite={onBeforeWrite} />
          )}
        </>
      ) : query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : (
        <p role="status" className="py-4 text-sm text-[var(--color-text-muted)]">
          Chargement de la demande...
        </p>
      )}
    </div>
  )
}
