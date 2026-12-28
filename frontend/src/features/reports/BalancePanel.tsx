import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { BalanceReportDto } from '../../api/types/reports'
import { useAuth } from '../../auth'
import { Alert, Button } from '../../components/ui'
import { triggerBlobDownload } from '../../utils/download'
import { formatMoney } from '../../utils/formatters'
import { monthName } from '../../utils/months'
import { getLocalDateInTimezone } from '../../utils/paymentStatus'
import { useAcademicContext } from '../academics/academicContextStore'
import { LedgerExportButton } from '../payments/LedgerExportButton'
import { useBalanceReportQuery } from './hooks'

const DATE_CLASS =
  'min-h-11 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm'

function exportBalance(report: BalanceReportDto) {
  const rows = report.months.map((m) => [m.month, m.collected, m.salaries, m.balance])
  const lines = [
    ['Mois', 'Encaissé (FCFA)', 'Salaires (FCFA)', 'Solde du mois (FCFA)'],
    ...rows,
    ['Total', report.total_collected, report.total_salaries, report.balance],
  ].map((row) => row.join(';'))
  // Le premier caractère indique l'UTF-8 à Excel
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  triggerBlobDownload(blob, `bilan-${report.date_from}-${report.date_to}.csv`)
}

/** Ce que l'école a encaissé et payé en salaires, mois par mois. */
export function BalancePanel() {
  const { school } = useAuth()
  const { activeYear, isLoading: isYearLoading } = useAcademicContext()
  const [chosenFrom, setChosenFrom] = useState('')
  const [chosenTo, setChosenTo] = useState('')

  // Par défaut : l'année scolaire, jusqu'à aujourd'hui au plus tard
  const today = getLocalDateInTimezone(school?.timezone ?? 'Africa/Douala')
  const lastDay = activeYear && activeYear.end_date < today ? activeYear.end_date : today
  const firstDay =
    activeYear && activeYear.start_date <= lastDay
      ? activeYear.start_date
      : `${today.slice(0, 7)}-01`
  const dateFrom = chosenFrom || firstDay
  const dateTo = chosenTo || lastDay
  const isPeriodValid = dateFrom <= dateTo

  const query = useBalanceReportQuery(
    { date_from: dateFrom, date_to: dateTo },
    isPeriodValid && !isYearLoading,
  )
  const report = isPeriodValid ? query.data : undefined

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
        <label className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
          Du
          <input
            type="date"
            value={dateFrom}
            max={dateTo}
            onChange={(e) => setChosenFrom(e.target.value)}
            className={DATE_CLASS}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-[var(--color-text-muted)]">
          Au
          <input
            type="date"
            value={dateTo}
            min={dateFrom}
            onChange={(e) => setChosenTo(e.target.value)}
            className={DATE_CLASS}
          />
        </label>
        <Button
          variant="secondary"
          className="min-h-11"
          disabled={!report || query.isPlaceholderData}
          onClick={() => report && exportBalance(report)}
        >
          Exporter en CSV
        </Button>
      </div>

      {!isPeriodValid ? (
        <Alert variant="warning">La date de début doit précéder la date de fin.</Alert>
      ) : query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !report ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement du bilan...
        </p>
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            <Total label="Pensions encaissées" amount={report.total_collected} />
            <Total label="Salaires versés" amount={report.total_salaries} />
            <Total label="Solde" amount={report.balance} isBalance />
          </dl>
          <BalanceTable report={report} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--color-text-muted)]">Détail des paiements</p>
            <LedgerExportButton params={{ date_from: dateFrom, date_to: dateTo }} asLink />
          </div>
        </>
      )}
    </div>
  )
}

const balanceColor = (amount: number, positive = '') =>
  amount < 0 ? 'text-[var(--color-red-ink)]' : positive

function Total({
  label,
  amount,
  isBalance = false,
}: {
  label: string
  amount: number
  isBalance?: boolean
}) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] px-5 py-4">
      <dt className="text-xs text-[var(--color-text-muted)]">{label}</dt>
      <dd
        className={`mt-1 text-xl font-bold tabular-nums ${
          isBalance ? balanceColor(amount, 'text-[var(--color-primary)]') : ''
        }`}
      >
        {formatMoney(amount)}
      </dd>
    </div>
  )
}

/** Sur téléphone, la devise est écrite une seule fois, au-dessus du tableau. */
function Amount({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap">
      {formatMoney(value, '').trim()}
      <span className="max-sm:hidden"> FCFA</span>
    </span>
  )
}

function BalanceTable({ report }: { report: BalanceReportDto }) {
  const withYear = report.months.length > 12
  const cell = 'px-1.5 max-sm:first:pl-2.5 max-sm:last:pr-2.5 py-3 text-right sm:px-5'
  return (
    <div>
      <p className="mb-1 text-right text-xs text-[var(--color-text-muted)] sm:hidden">
        Montants en FCFA
      </p>
      <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
        <table className="w-full text-xs tabular-nums sm:text-sm">
          <caption className="sr-only">Encaissements et salaires, mois par mois</caption>
          <thead className="bg-[var(--color-bg)] text-xs text-[var(--color-text-muted)]">
            <tr>
              <th scope="col" className="px-1.5 max-sm:first:pl-2.5 max-sm:last:pr-2.5 py-3 text-left font-medium sm:px-5">
                Mois
              </th>
              {['Encaissé', 'Salaires', 'Solde du mois'].map((title) => (
                <th key={title} scope="col" className={`${cell} font-medium`}>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.months.map((line) => (
              <tr key={line.month} className="border-t border-[var(--color-border)]">
                <th scope="row" className="px-1.5 max-sm:first:pl-2.5 max-sm:last:pr-2.5 py-3 text-left font-normal sm:px-5">
                  {monthName(line.month, withYear)}
                </th>
                <td className={cell}>
                  <Amount value={line.collected} />
                </td>
                <td className={cell}>
                  <Amount value={line.salaries} />
                </td>
                <td className={`${cell} ${balanceColor(line.balance)}`}>
                  <Amount value={line.balance} />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-[var(--color-bg)] font-bold">
            <tr className="border-t-2 border-[#c4cfde]">
              <th scope="row" className="px-1.5 max-sm:first:pl-2.5 max-sm:last:pr-2.5 py-3.5 text-left sm:px-5">
                Total
              </th>
              <td className={cell}>
                <Amount value={report.total_collected} />
              </td>
              <td className={cell}>
                <Amount value={report.total_salaries} />
              </td>
              <td className={`${cell} ${balanceColor(report.balance, 'text-[var(--color-primary)]')}`}>
                <Amount value={report.balance} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
