import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadPaymentReceiptPdf } from '../../api/resources/documents'
import { Alert, Button, Modal } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatDateTimeFr, formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { usePaymentDetailQuery } from './hooks'

export function ReceiptModal({
  paymentId,
  onClose,
}: {
  paymentId: string | null
  onClose: () => void
}) {
  const detailQuery = usePaymentDetailQuery(paymentId ?? undefined, Boolean(paymentId))
  const receipt = detailQuery.data
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)

  const handleDownloadPdf = async () => {
    if (!receipt) return
    setIsDownloadingPdf(true)
    setPdfError(null)
    try {
      const { blob, filename } = await downloadPaymentReceiptPdf(receipt.id)
      triggerBlobDownload(blob, filename)
    } catch (err) {
      setPdfError(getHumanErrorMessage(err))
    } finally {
      setIsDownloadingPdf(false)
    }
  }

  return (
    <Modal
      isOpen={Boolean(paymentId)}
      onClose={onClose}
      title={receipt ? `Reçu de paiement ${receipt.receipt_number}` : 'Reçu de paiement'}
    >
      {detailQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement du reçu...
        </p>
      ) : detailQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(detailQuery.error)}</Alert>
      ) : receipt ? (
        <div className="space-y-4">
          <div className="print-receipt rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--color-border)] pb-3">
              <div>
                <p className="text-base font-bold text-[var(--color-text)]">{receipt.school_name}</p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {receipt.school_city} · Année {receipt.academic_year_label}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                  Reçu n°
                </p>
                <p className="text-base font-bold font-mono text-[var(--color-primary)]">
                  {receipt.receipt_number}
                </p>
              </div>
            </div>

            {receipt.status === 'CANCELLED' && (
              <Alert variant="danger" title="PAIEMENT ANNULÉ">
                <p>
                  Annulé le{' '}
                  {receipt.cancelled_at ? formatDateTimeFr(receipt.cancelled_at) : '—'} par{' '}
                  {receipt.cancelled_by_name ?? '—'}.
                </p>
                {receipt.cancellation_reason && (
                  <p className="mt-1 font-medium">Motif : {receipt.cancellation_reason}</p>
                )}
              </Alert>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-[var(--color-text-muted)]">Élève</dt>
                <dd className="font-semibold text-[var(--color-text)]">
                  {receipt.student_name} ({receipt.student_matricule})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-text-muted)]">Classe</dt>
                <dd className="font-medium text-[var(--color-text)]">{receipt.classroom_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-text-muted)]">Tranche concernée</dt>
                <dd className="font-medium text-[var(--color-text)]">
                  {receipt.installment_label}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-text-muted)]">Mode de règlement</dt>
                <dd className="font-medium text-[var(--color-text)]">
                  {PAYMENT_METHOD_LABELS[receipt.payment_method]}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-text-muted)]">Date d’encaissement</dt>
                <dd className="font-medium text-[var(--color-text)]">
                  {formatDateTimeFr(receipt.paid_at)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-text-muted)]">Caissier / Opérateur</dt>
                <dd className="font-medium text-[var(--color-text)]">
                  {receipt.recorded_by_name}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg bg-[var(--color-surface-muted)] px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-text)]">Montant versé</span>
              <span
                className={`text-xl font-bold ${
                  receipt.status === 'CANCELLED'
                    ? 'line-through text-[var(--color-danger)]'
                    : 'text-[var(--color-text)]'
                }`}
              >
                {formatMoney(receipt.amount)}
              </span>
            </div>

            {receipt.note && (
              <p className="text-xs text-[var(--color-text-muted)]">Note : {receipt.note}</p>
            )}

            <p className="text-[11px] text-[var(--color-text-muted)] border-t border-[var(--color-border)] pt-2">
              Reçu provisoire imprimable — le téléchargement PDF officiel est disponible ci-dessous.
            </p>
          </div>

          {pdfError && <Alert variant="danger">{pdfError}</Alert>}

          <div className="no-print flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Fermer
            </Button>
            <Button
              type="button"
              variant="secondary"
              isLoading={isDownloadingPdf}
              onClick={() => void handleDownloadPdf()}
            >
              Télécharger le PDF
            </Button>
            <Button type="button" onClick={() => window.print()}>
              Imprimer le reçu
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
