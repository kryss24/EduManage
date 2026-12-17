import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadPaymentReceiptPdf } from '../../api/resources/documents'
import { Alert, Button, Modal } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatDateTimeFr, formatFcfaInWords, formatMoney } from '../../utils/formatters'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { usePaymentDetailQuery } from './hooks'

function SchoolCrestIcon() {
  return (
    <div
      className="w-12 h-12 rounded-xl bg-[var(--color-primary)] text-white flex items-center justify-center shrink-0 shadow-xs"
      aria-hidden="true"
    >
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.8}
          d="M12 3L2 8l10 5 10-5-10-5zm-6 8.5V16c0 1.66 2.69 3 6 3s6-1.34 6-3v-4.5M20 9v6"
        />
      </svg>
    </div>
  )
}

function OfficialSchoolStamp({
  schoolName,
  cancelled,
}: {
  schoolName: string
  cancelled: boolean
}) {
  const strokeColor = cancelled ? '#dc2626' : '#15803d'
  const label = cancelled ? 'ANNULÉ' : 'PAYÉ · VALIDÉ'
  const shortSchool = schoolName.replace(/^\[DEMO\]\s*/i, '').slice(0, 22).toUpperCase()

  return (
    <svg
      className="w-24 h-24 shrink-0 select-none opacity-85"
      viewBox="0 0 120 120"
      aria-hidden="true"
    >
      <circle cx="60" cy="60" r="54" fill="none" stroke={strokeColor} strokeWidth="2.5" />
      <circle
        cx="60"
        cy="60"
        r="47"
        fill="none"
        stroke={strokeColor}
        strokeWidth="1"
        strokeDasharray="3 2"
      />
      <text
        x="60"
        y="34"
        textAnchor="middle"
        fill={strokeColor}
        fontSize="7.5"
        fontWeight="700"
        letterSpacing="0.8"
      >
        ÉCONOMAT SCOLAIRE
      </text>
      <rect
        x="16"
        y="47"
        width="88"
        height="24"
        rx="4"
        fill={cancelled ? '#fee2e2' : '#dcfce7'}
        stroke={strokeColor}
        strokeWidth="1.5"
      />
      <text
        x="60"
        y="63"
        textAnchor="middle"
        fill={strokeColor}
        fontSize="10.5"
        fontWeight="800"
        letterSpacing="1"
      >
        {label}
      </text>
      <text
        x="60"
        y="90"
        textAnchor="middle"
        fill={strokeColor}
        fontSize="6.5"
        fontWeight="600"
      >
        {shortSchool}
      </text>
    </svg>
  )
}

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

  const isCancelled = receipt?.status === 'CANCELLED'

  return (
    <Modal
      isOpen={Boolean(paymentId)}
      onClose={onClose}
      size="lg"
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
          <article className="print-receipt rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-xs">
            {/* Bandeau supérieur aux couleurs de l'établissement */}
            <div className="h-2 bg-[var(--color-primary)]" aria-hidden="true" />

            <div className="p-5 space-y-5">
              {/* En-tête officiel établissement & numéro de quittance */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[var(--color-primary)] pb-4">
                <div className="flex items-start gap-3 min-w-0">
                  <SchoolCrestIcon />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-primary-hover)]">
                      Service de l’Économat &amp; Scolarité
                    </p>
                    <h3 className="text-lg font-bold uppercase tracking-tight text-[var(--color-text)] leading-snug">
                      {receipt.school_name}
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                      {receipt.school_city} · Année scolaire {receipt.academic_year_label}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-right shrink-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Reçu de scolarité
                  </p>
                  <p className="text-base font-bold font-mono text-[var(--color-text)] mt-0.5">
                    N° {receipt.receipt_number}
                  </p>
                  <span
                    className={`mt-1.5 inline-block px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wide ${
                      isCancelled
                        ? 'bg-[var(--color-danger-light)] text-[var(--color-danger)]'
                        : 'bg-[var(--color-primary-light)] text-[var(--color-primary-hover)]'
                    }`}
                  >
                    {isCancelled ? 'QUITTANCE ANNULÉE' : 'QUITTANCE VALIDE'}
                  </span>
                </div>
              </div>

              {isCancelled && (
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

              {/* Fiche d'identification élève */}
              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                      Reçu de (Élève)
                    </dt>
                    <dd className="font-bold text-[var(--color-text)] text-base">
                      {receipt.student_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                      Matricule
                    </dt>
                    <dd className="font-mono font-semibold text-[var(--color-text)]">
                      {receipt.student_matricule}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                      Classe
                    </dt>
                    <dd className="font-semibold text-[var(--color-text)]">
                      {receipt.classroom_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                      Date d’encaissement
                    </dt>
                    <dd className="font-medium text-[var(--color-text)]">
                      {formatDateTimeFr(receipt.paid_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wide text-[var(--color-text-muted)]">
                      Mode de règlement
                    </dt>
                    <dd className="font-medium text-[var(--color-text)]">
                      {PAYMENT_METHOD_LABELS[receipt.payment_method]}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Détail comptable du versement */}
              <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[var(--color-surface-muted)] border-b border-[var(--color-border)] text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                      <th scope="col" className="py-2.5 px-3 font-semibold">
                        Désignation / Tranche
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold">
                        Année
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-semibold text-right">
                        Montant encaissé
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-[var(--color-border)]">
                      <td className="py-3 px-3 font-medium text-[var(--color-text)]">
                        Frais de scolarité — {receipt.installment_label}
                      </td>
                      <td className="py-3 px-3 text-[var(--color-text-muted)]">
                        {receipt.academic_year_label}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-semibold tabular-nums ${
                          isCancelled
                            ? 'line-through text-[var(--color-danger)]'
                            : 'text-[var(--color-text)]'
                        }`}
                      >
                        {formatMoney(receipt.amount)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-[var(--color-primary-light)]/50">
                      <td
                        colSpan={2}
                        className="py-3 px-3 text-xs font-bold uppercase tracking-wider text-[var(--color-text)]"
                      >
                        Total net encaissé
                      </td>
                      <td
                        className={`py-3 px-3 text-right text-lg font-extrabold tabular-nums ${
                          isCancelled
                            ? 'line-through text-[var(--color-danger)]'
                            : 'text-[var(--color-primary-hover)]'
                        }`}
                      >
                        {formatMoney(receipt.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Montant en toutes lettres & observations */}
              <div className="space-y-1.5 text-xs">
                <p className="text-[var(--color-text)] bg-[var(--color-bg)] border border-dashed border-[var(--color-border)] rounded-md px-3 py-2">
                  <span className="text-[var(--color-text-muted)]">
                    Arrêté le présent reçu à la somme de :{' '}
                  </span>
                  <strong className="font-semibold text-[var(--color-text)]">
                    {formatFcfaInWords(receipt.amount)}
                  </strong>
                  .
                </p>
                {receipt.note && (
                  <p className="text-[var(--color-text-muted)] px-1">
                    <span className="font-medium text-[var(--color-text)]">Observations : </span>
                    {receipt.note}
                  </p>
                )}
              </div>

              {/* Zone signatures & cachet officiel */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-dashed border-[var(--color-border)] items-end">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
                  <div className="text-xs space-y-1 min-w-0">
                    <p className="font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                      Visa &amp; Cachet de l’Économat
                    </p>
                    <p className="font-medium text-[var(--color-text)] truncate">
                      Caissier : {receipt.recorded_by_name}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      Fait à {receipt.school_city}, le {formatDateTimeFr(receipt.paid_at)}
                    </p>
                  </div>
                  <OfficialSchoolStamp schoolName={receipt.school_name} cancelled={isCancelled} />
                </div>

                <div className="rounded-lg border border-dashed border-[var(--color-border)] p-3 h-full flex flex-col justify-between min-h-24">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                    Signature du Parent / Tuteur
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)] italic pt-6">
                    Lu et approuvé · Pour valoir ce que de droit
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-center text-[var(--color-text-muted)] border-t border-[var(--color-border)] pt-2.5">
                Document officiel d’établissement scolaire à conserver sans rature. Le justificatif
                PDF certifié est téléchargeable ci-dessous.
              </p>
            </div>
          </article>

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
