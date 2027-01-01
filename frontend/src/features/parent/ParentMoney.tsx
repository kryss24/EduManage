import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadPaymentReceiptPdf } from '../../api/resources/documents'
import type { ParentChildDto, ParentTuitionSummaryDto } from '../../api/types/parent'
import { ProgressLine, Alert } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatMoney, formatDateFr } from '../../utils/formatters'
import { useStudentTuitionStatusQuery } from '../payments/hooks'
import { ReceiptModal } from '../payments/ReceiptModal'
import { LINK_CLASS } from './linkClass'
import { SheetSection, SheetLoading } from './ParentSheet'

export function Tuition({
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

export function Receipts({ child }: { child: ParentChildDto }) {
  const [openReceiptId, setOpenReceiptId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const query = useStudentTuitionStatusQuery(
    child.student_id,
    child.academic_year || undefined,
    true,
    child.school,
  )
  const payments = query.data?.payments ?? []

  const handleDownload = async (paymentId: string) => {
    setDownloadingId(paymentId)
    setDownloadError(null)
    try {
      const { blob, filename } = await downloadPaymentReceiptPdf(paymentId, child.school)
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
      <ReceiptModal
        paymentId={openReceiptId}
        schoolId={child.school}
        onClose={() => setOpenReceiptId(null)}
      />
    </>
  )
}
