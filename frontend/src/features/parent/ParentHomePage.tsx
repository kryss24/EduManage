import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadPaymentReceiptPdf } from '../../api/resources/documents'
import type { ParentChildDto, ParentTuitionSummaryDto } from '../../api/types/parent'
import { Alert, EmptyState, ProgressLine } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatDateFr, formatMoney } from '../../utils/formatters'
import { useStudentTuitionStatusQuery } from '../payments/hooks'
import { ReceiptModal } from '../payments/ReceiptModal'
import { useSchoolNoticesQuery } from '../notices/hooks'
import { useParentChildOverviewQuery, useParentNotificationsQuery } from './hooks'
import { ParentChildSelector } from './ParentChildSelector'
import { ParentSheet, SheetLoading, SheetSection, SheetTitle } from './ParentSheet'
import { useActiveChild } from './useActiveChild'

const LINK_CLASS = 'text-action text-sm text-[var(--color-action)]'

/** L'essentiel du moment. Les notes, la moyenne et le rang sont dans « Résultats ». */
export function ParentHomePage() {
  const { query, childrenList, activeChild, selectChild } = useActiveChild()
  const noticesQuery = useSchoolNoticesQuery()
  const notices = (noticesQuery.data?.results ?? []).filter(
    (notice) =>
      notice.student
        ? notice.student === activeChild?.student_id
        : notice.classroom === null || notice.classroom === activeChild?.classroom,
  )

  if (query.isError) {
    return (
      <ParentSheet>
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      </ParentSheet>
    )
  }
  if (query.isLoading) {
    return (
      <ParentSheet>
        <SheetLoading>Ouverture du carnet...</SheetLoading>
      </ParentSheet>
    )
  }
  if (!activeChild) {
    return (
      <ParentSheet>
        <EmptyState
          title="Aucun enfant rattaché"
          description="Contactez l’administration de l’école pour associer votre compte."
        />
      </ParentSheet>
    )
  }

  return (
    <ParentSheet
      tabs={
        <ParentChildSelector
          childrenList={childrenList}
          selectedStudentId={activeChild.student_id}
          onSelect={selectChild}
        />
      }
    >
      {notices.length > 0 && (
        <section
          aria-labelledby="notices-title"
          className="mb-5 border-l-4 border-[var(--color-accent)] pl-3"
        >
          <h2
            id="notices-title"
            className="font-cursive leading-loose text-[var(--color-brand-navy)]"
          >
            {notices.length > 1 ? 'Mots de l’école' : 'Mot de l’école'}
          </h2>
          <ul className="space-y-3 text-sm">
            {notices.map((notice) => (
              <li key={notice.id}>
                <p className="break-words whitespace-pre-line">{notice.message}</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {[
                    formatDateFr(notice.published_at ?? notice.created_at),
                    notice.author_name,
                    notice.student_name
                      ? `Pour les parents de ${notice.student_name}`
                      : notice.classroom_name && `Classe ${notice.classroom_name}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ChildHome key={activeChild.student_id} child={activeChild} />
    </ParentSheet>
  )
}

function ChildHome({ child }: { child: ParentChildDto }) {
  const overviewQuery = useParentChildOverviewQuery(child.student_id)
  const overview = overviewQuery.data
  const published = (overview?.sequences ?? []).filter((s) => s.is_published)
  const lastPublished = published[published.length - 1]

  return (
    <>
      <SheetTitle note={`${child.classroom_name} · Année ${child.academic_year_label}`}>
        {child.first_name} {child.last_name}
      </SheetTitle>
      {(child.fr_teacher_name || child.en_teacher_name) && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          {child.fr_teacher_name && (
            <>
              <dt className="text-[var(--color-text-muted)]">Français</dt>
              <dd>{child.fr_teacher_name}</dd>
            </>
          )}
          {child.en_teacher_name && (
            <>
              <dt className="text-[var(--color-text-muted)]">Anglais</dt>
              <dd>{child.en_teacher_name}</dd>
            </>
          )}
        </dl>
      )}

      <SchoolNotes childId={child.student_id} />

      {overviewQuery.isError ? (
        <div className="mt-6">
          <Alert variant="danger">{getHumanErrorMessage(overviewQuery.error)}</Alert>
        </div>
      ) : !overview ? (
        <SheetLoading>Chargement de la pension...</SheetLoading>
      ) : (
        <>
          <Tuition child={child} summary={overview.tuition_summary} />
          <SheetSection title="Résultats">
            {lastPublished ? (
              <p className="text-sm">
                Les notes de la Séquence {lastPublished.number} sont publiées.{' '}
                <Link
                  to={`/parent/results?child=${encodeURIComponent(child.student_id)}`}
                  className={LINK_CLASS}
                >
                  Voir le relevé de notes
                </Link>
              </p>
            ) : (
              <p className="text-sm text-[var(--color-text-muted)]">
                Aucune séquence n’est encore publiée.
              </p>
            )}
          </SheetSection>
        </>
      )}
    </>
  )
}

/** Notifications non lues : celles de l'enfant affiché et celles adressées à toute la famille. */
function SchoolNotes({ childId }: { childId: string }) {
  const query = useParentNotificationsQuery()
  const unread = (query.data?.results ?? []).filter(
    (n) => !n.is_read && (n.student_id === null || n.student_id === childId),
  )

  return (
    <SheetSection
      title="Notifications"
      action={
        <Link to={`/parent/notifications?child=${encodeURIComponent(childId)}`} className={LINK_CLASS}>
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

function Tuition({
  child,
  summary,
}: {
  child: ParentChildDto
  summary: ParentTuitionSummaryDto
}) {
  const [showReceipts, setShowReceipts] = useState(false)
  const { overall_status, total_due, total_paid, total_remaining, next_installment } = summary
  const configured = overall_status !== 'UNCONFIGURED' && total_due > 0

  return (
    <SheetSection title="Pension">
      {!configured ? (
        <p className="text-sm text-[var(--color-text-muted)]">
          L’école n’a pas encore fixé la pension de cette classe.
        </p>
      ) : (
        <>
          <p className="text-lg font-bold text-[var(--color-brand-navy)]">
            {total_remaining > 0
              ? `Il reste ${formatMoney(total_remaining)} à payer`
              : 'La pension est entièrement payée'}
          </p>
          <ProgressLine value={(total_paid / total_due) * 100} className="mt-2" />
          <p className="mt-1.5 text-sm text-[var(--color-text-muted)]">
            {formatMoney(total_paid)} payés sur {formatMoney(total_due)}
          </p>
          {next_installment && (
            <p className="mt-2 text-sm">
              <strong>{next_installment.label}</strong> :{' '}
              {formatMoney(next_installment.remaining_amount)} avant le{' '}
              {formatDateFr(next_installment.due_date)}
            </p>
          )}
        </>
      )}
      <button
        type="button"
        aria-expanded={showReceipts}
        onClick={() => setShowReceipts((open) => !open)}
        className={`${LINK_CLASS} mt-2 min-h-10`}
      >
        {showReceipts ? 'Masquer les reçus' : 'Voir les reçus de paiement'}
      </button>
      {showReceipts && <Receipts child={child} />}
    </SheetSection>
  )
}

function Receipts({ child }: { child: ParentChildDto }) {
  const [openReceiptId, setOpenReceiptId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const query = useStudentTuitionStatusQuery(
    child.student_id,
    child.academic_year || undefined,
    true,
  )
  const payments = query.data?.payments ?? []

  const handleDownload = async (paymentId: string) => {
    setDownloadingId(paymentId)
    setDownloadError(null)
    try {
      const { blob, filename } = await downloadPaymentReceiptPdf(paymentId)
      triggerBlobDownload(blob, filename)
    } catch (err) {
      setDownloadError(getHumanErrorMessage(err))
    } finally {
      setDownloadingId(null)
    }
  }

  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (query.isLoading) return <SheetLoading>Chargement des reçus...</SheetLoading>
  if (payments.length === 0) {
    return <p className="text-sm text-[var(--color-text-muted)]">Aucun reçu pour le moment.</p>
  }

  return (
    <>
      {downloadError && <Alert variant="danger">{downloadError}</Alert>}
      <ul className="divide-y divide-[var(--color-ruling)] border-t border-[var(--color-ruling)]">
        {payments.map((p) => {
          const cancelled = p.status === 'CANCELLED'
          return (
            <li key={p.id} className="py-3">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold">{p.installment_label}</span>
                <span
                  className={`font-bold tabular-nums ${
                    cancelled ? 'text-[var(--color-danger)] line-through' : ''
                  }`}
                >
                  {formatMoney(p.amount)}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                {formatDateFr(p.paid_at)} · N° {p.receipt_number}
                {cancelled && ' · Annulé'}
              </p>
              <div className="mt-1 flex gap-5">
                <button
                  type="button"
                  aria-label={`Voir le reçu ${p.receipt_number}`}
                  onClick={() => setOpenReceiptId(p.id)}
                  className={`${LINK_CLASS} min-h-10`}
                >
                  Voir le reçu
                </button>
                <button
                  type="button"
                  aria-label={`Télécharger le reçu ${p.receipt_number} (PDF)`}
                  disabled={downloadingId === p.id}
                  onClick={() => void handleDownload(p.id)}
                  className={`${LINK_CLASS} min-h-10`}
                >
                  {downloadingId === p.id ? 'Téléchargement...' : 'Télécharger (PDF)'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <ReceiptModal paymentId={openReceiptId} onClose={() => setOpenReceiptId(null)} />
    </>
  )
}
