import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { downloadOwnSalaryReceipt } from '../../api/resources/salaries'
import type { OwnSalaryDto } from '../../api/types/salaries'
import { useAuth } from '../../auth'
import { Alert } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatMoney } from '../../utils/formatters'
import { monthName } from '../../utils/months'
import { PAYMENT_METHOD_LABELS } from '../../utils/paymentStatus'
import { useYearsQuery } from '../academics/hooks'
import { useOwnSalariesQuery } from './hooks'
import { ownSalaryLines, type OwnSalaryLine } from './ownSalaryLines'

/** Les versements de l'enseignant dans l'école ouverte, une année scolaire à la fois. */
export function MySalariesPage() {
  const { school } = useAuth()
  const yearsQuery = useYearsQuery({ ordering: '-start_date', page_size: 100 })
  const salariesQuery = useOwnSalariesQuery()
  const [chosenYearId, setChosenYearId] = useState('')

  const years = yearsQuery.data?.results ?? []
  const year = years.find((y) => y.id === chosenYearId) ?? years.find((y) => y.is_active) ?? years[0]
  const error = yearsQuery.error ?? salariesQuery.error

  const formatDay = (moment: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      timeZone: school?.timezone ?? 'Africa/Douala',
      ...options,
    }).format(new Date(moment))

  const lines = year && salariesQuery.data ? ownSalaryLines(year, salariesQuery.data.results) : []
  const received = lines.flatMap(({ payment }) => (payment?.status === 'VALID' ? [payment] : []))
  const lastPaidAt = received
    .map((payment) => payment.paid_at)
    .sort()
    .at(-1)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl">Mes salaires</h1>
        {year && (
          <label className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
            Année scolaire
            <select
              value={year.id}
              onChange={(e) => setChosenYearId(e.target.value)}
              className="min-h-11 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-medium text-[var(--color-brand-navy)]"
            >
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {error ? (
        <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
      ) : !yearsQuery.data || !salariesQuery.data ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement des salaires...
        </p>
      ) : !year ? (
        <Alert variant="info">L’école n’a pas encore ouvert d’année scolaire.</Alert>
      ) : (
        <>
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--color-text-muted)]">
            <span>
              Reçu cette année{' '}
              <strong className="text-[var(--color-text)]">
                {formatMoney(received.reduce((sum, payment) => sum + payment.amount, 0))}
              </strong>
            </span>
            {lastPaidAt && (
              <span>
                Dernier paiement{' '}
                <strong className="text-[var(--color-text)]">
                  {formatDay(lastPaidAt, { month: 'long' })}
                </strong>
              </span>
            )}
          </p>
          <SalaryRegister
            lines={lines}
            monthlySalary={salariesQuery.data.monthly_salary}
            formatPaidAt={(moment) => formatDay(moment, { month: 'short', year: 'numeric' })}
          />
          <p className="text-sm text-[var(--color-text-muted)]">
            Une erreur ? Parlez-en à la direction.
          </p>
        </>
      )}
    </div>
  )
}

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

const CELL = 'py-1 sm:py-3.5 sm:not-last:pr-4'

/** Les rôles sont écrits : sur téléphone, l'affichage en grille ferait oublier le tableau. */
function SalaryRegister({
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
      {receipt.isError && (
        <Alert variant="danger">{getHumanErrorMessage(receipt.error)}</Alert>
      )}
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
          {lines.map(({ month, payment }) => {
            const isCancelled = payment?.status === 'CANCELLED'
            const amount = payment?.amount ?? monthlySalary
            return (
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
          })}
        </tbody>
      </table>
    </div>
  )
}
