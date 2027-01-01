import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { useAuth } from '../../auth'
import { Alert } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { useYearsQuery } from '../academics/hooks'
import { useOwnSalariesQuery } from './hooks'
import { ownSalaryLines } from './ownSalaryLines'
import { SalaryRegister } from './SalaryRegister'

/** Les versements de l'enseignant dans l'école ouverte, une année scolaire à la fois. */
export function OwnPayments() {
  const { school } = useAuth()
  const yearsQuery = useYearsQuery({ ordering: '-start_date', page_size: 100 })
  const salariesQuery = useOwnSalariesQuery()
  const [chosenYearId, setChosenYearId] = useState('')

  const years = yearsQuery.data?.results ?? []
  const year =
    years.find((y) => y.id === chosenYearId) ?? years.find((y) => y.is_active) ?? years[0]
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
      {year && (
        <label className="flex w-fit items-center gap-2 text-sm text-[var(--color-text-muted)]">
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
