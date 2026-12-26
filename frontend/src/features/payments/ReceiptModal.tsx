import { useState } from 'react'
import { createPortal } from 'react-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadPaymentReceiptPdf } from '../../api/resources/documents'
import { Alert, Button, Modal } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { usePaymentDetailQuery } from './hooks'
import { ReceiptSheet } from './ReceiptSheet'

export function ReceiptModal({
  paymentId,
  schoolId,
  onClose,
}: {
  paymentId: string | null
  /** École du reçu, pour un parent qui en a plusieurs. */
  schoolId?: string
  onClose: () => void
}) {
  const detailQuery = usePaymentDetailQuery(paymentId ?? undefined, Boolean(paymentId), schoolId)
  const receipt = detailQuery.data
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)

  const handleDownloadPdf = async () => {
    if (!receipt) return
    setIsDownloadingPdf(true)
    setPdfError(null)
    try {
      const { blob, filename } = await downloadPaymentReceiptPdf(receipt.id, schoolId)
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
      size="2xl"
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
          <ReceiptSheet receipt={receipt} />
          {/* Copie hors de la fenêtre : seule imprimée (voir @media print). */}
          {createPortal(
            <div className="receipt-print" aria-hidden="true">
              <ReceiptSheet receipt={receipt} />
            </div>,
            document.body,
          )}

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
