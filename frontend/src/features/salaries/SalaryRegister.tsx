import { useMutation } from '@tanstack/react-query'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadOwnSalaryReceipt } from '../../api/resources/salaries'
import type { OwnSalaryDto } from '../../api/types/salaries'
import { Alert } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatMoney } from '../../utils/formatters'
import { monthName } from '../../utils/months'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { lineText, signedMoney } from '../payroll/format'
import type { OwnSalaryLine } from './ownSalaryLines'

const PILL = 'inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap'

function SalaryStatus({ payment }: { payment?: OwnSalaryDto }) {
  if (!payment) {
    return (
      <span className={`${PILL} border border-[#c4cfde] text-[var(--color-text-muted)]`}>
        Pas encore payé
      </span>
    )
  }
  if (payment.status === 'VALID') {
    return (
      <span className={`${PILL} bg-[var(--color-primary-light)] text-[var(--color-primary)]`}>
        Payé
      </span>
    )
  }
  return (
    <>
      <span className={`${PILL} bg-[var(--color-danger-light)] text-[#991b1b] line-through`}>
        Annulé
      </span>
      {payment.cancellation_reason && (
        <span className="ml-2 break-words text-[var(--color-text-muted)]">
          {payment.cancellation_reason}
        </span>
      )}
    </>
  )
}

/** Heures, corrections ou retenue qui expliquent le montant. */
function PaidDetail({ payment }: { payment: OwnSalaryDto }) {
  return (
    <tr role="row" className="max-sm:block">
      <td role="cell" colSpan={6} className="pb-3.5 text-[var(--color-text-muted)] max-sm:block">
        {payment.lines.map((line) => (
          <p key={line.label}>
            {lineText(line)} : {signedMoney(line.amount)}
          </p>
        ))}
      </td>
    </tr>
  )
}

const CELL = 'py-1 sm:py-3.5 sm:not-last:pr-4'

/** Les rôles sont écrits : sur téléphone, l'affichage en grille ferait oublier le tableau. */
export function SalaryRegister({
  lines,
  monthlySalary,
  formatPaidAt,
}: {
  lines: OwnSalaryLine[]
  monthlySalary: number | null
  formatPaidAt: (moment: string) => string
}) {
  const receipt = useMutation({
    mutationFn: downloadOwnSalaryReceipt,
    onSuccess: ({ blob, filename }) => triggerBlobDownload(blob, filename),
  })
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 sm:overflow-x-auto sm:px-6">
      {receipt.isError && <Alert variant="danger">{getHumanErrorMessage(receipt.error)}</Alert>}
      <table role="table" className="w-full text-sm max-sm:block">
        <caption className="sr-only">Mes salaires, mois par mois</caption>
        <thead role="rowgroup" className="max-sm:sr-only">
          <tr role="row" className="text-left text-xs text-[var(--color-text-muted)]">
            {['Mois', 'Montant', 'Date de paiement', 'Mode', 'Statut', 'Reçu'].map((title) => (
              <th
                key={title}
                role="columnheader"
                scope="col"
                className={`${CELL} font-medium last:text-right`}
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-sm:block">
          {lines.flatMap(({ month, payment }) => {
            const isCancelled = payment?.status === 'CANCELLED'
            const amount = payment?.amount ?? monthlySalary
            const row = (
              <tr
                key={payment?.id ?? month}
                role="row"
                className={`border-t border-[var(--color-border)] max-sm:grid max-sm:grid-cols-2 max-sm:items-center max-sm:py-2.5 max-sm:first:border-t-0 ${
                  isCancelled ? 'bg-[var(--color-bg)]' : ''
                }`}
              >
                <th role="rowheader" scope="row" className={`${CELL} text-left font-medium`}>
                  {monthName(month)}
                </th>
                <td
                  role="cell"
                  className={`${CELL} whitespace-nowrap tabular-nums max-sm:text-right ${
                    isCancelled ? 'line-through' : ''
                  } ${payment && !isCancelled ? 'font-semibold' : 'text-[var(--color-text-muted)]'}`}
                >
                  {amount === null ? '—' : formatMoney(amount)}
                </td>
                <td
                  role="cell"
                  className={`${CELL} whitespace-nowrap text-[var(--color-text-muted)] ${payment ? '' : 'max-sm:hidden'}`}
                >
                  {payment ? formatPaidAt(payment.paid_at) : '—'}
                </td>
                <td
                  role="cell"
                  className={`${CELL} text-[var(--color-text-muted)] max-sm:text-right ${payment ? '' : 'max-sm:hidden'}`}
                >
                  {payment ? PAYMENT_METHOD_LABELS[payment.payment_method] : '—'}
                </td>
                <td role="cell" className={`${CELL} ${isCancelled ? 'max-sm:col-span-2' : ''}`}>
                  <SalaryStatus payment={payment} />
                </td>
                <td
                  role="cell"
                  className={`${CELL} text-right ${payment?.status === 'VALID' ? '' : 'max-sm:hidden'}`}
                >
                  {payment?.status === 'VALID' ? (
                    <button
                      type="button"
                      disabled={receipt.isPending}
                      aria-label={`Reçu de ${monthName(month).toLowerCase()}`}
                      onClick={() => receipt.mutate(payment.id)}
                      className="text-action text-sm text-[var(--color-primary)] underline underline-offset-4"
                    >
                      Reçu
                    </button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            )
            return payment?.lines.length
              ? [row, <PaidDetail key={`${payment.id} détail`} payment={payment} />]
              : [row]
          })}
        </tbody>
      </table>
    </div>
  )
}
