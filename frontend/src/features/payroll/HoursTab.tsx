import { Link, useSearchParams } from 'react-router-dom'
import type { TeacherHoursDto } from '../../api/types/payroll'
import { Segments } from '../../components/ui'
import { formatMoney } from '../../utils/formatters'
import { hoursShort, hoursWith } from '../../utils/hours'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { currentMonth, hoursPath } from './format'
import { useMonthHoursQuery } from './hooks'
import { MonthSelect } from './MonthSelect'
import { PayrollError } from './PayrollError'
import { PermanentsView } from './PermanentsView'

type View = 'hourly' | 'permanents'

/** Heures des vacataires et relevé des permanents, un mois à la fois. */
export function HoursTab() {
  const [params, setParams] = useSearchParams()
  const month = params.get('month') || currentMonth()
  const view: View = params.get('view') === 'permanents' ? 'permanents' : 'hourly'
  const show = (next: { month?: string; view?: View }) =>
    setParams({ tab: 'hours', month, view, ...next })
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <MonthSelect month={month} onChange={(value) => show({ month: value })} />
        <Segments
          label="Enseignants montrés"
          options={[
            ['hourly', 'Vacataires'],
            ['permanents', 'Permanents'],
          ]}
          value={view}
          onChange={(value) => show({ view: value })}
        />
      </div>
      {view === 'hourly' ? <HourlyView month={month} /> : <PermanentsView month={month} />}
    </div>
  )
}

function HourlyView({ month }: { month: string }) {
  const { data, error } = useMonthHoursQuery(month)
  if (error) return <PayrollError error={error} />
  if (!data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des heures...
      </p>
    )
  }
  if (data.teachers.length === 0) {
    return (
      <p className="border-y border-[var(--color-ruling)] py-8 text-center text-sm text-[var(--color-text-muted)]">
        Aucun vacataire. Le contrat et le taux horaire se choisissent sur la fiche de l’enseignant.
      </p>
    )
  }
  const total = (key: 'pending_minutes' | 'validated_minutes' | 'validated_amount') =>
    data.teachers.reduce((sum, row) => sum + row[key], 0)
  return (
    <>
      <p>
        {hoursShort(total('pending_minutes'))} à valider.{' '}
        {hoursWith(total('validated_minutes'), 'validée')}, soit{' '}
        {formatMoney(total('validated_amount'))}.
      </p>
      <HourlyTable month={month} rows={data.teachers} />
      <p className="text-sm text-[var(--color-text-muted)]">
        Une heure est proposée quand le cours était prévu, que l’arrivée de l’enseignant est notée
        et que l’appel est terminé.
      </p>
    </>
  )
}

const COLUMNS = [
  'Enseignant',
  'Taux horaire',
  'À valider',
  'Validées',
  'Montant validé',
  'Salaire du mois',
]

function HourlyTable({ month, rows }: { month: string; rows: TeacherHoursDto[] }) {
  return (
    <div
      tabIndex={0}
      role="group"
      aria-label="Tableau défilant"
      className="relative overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]"
    >
      <table className="w-full text-left text-sm whitespace-nowrap">
        <caption className="sr-only">Heures des vacataires</caption>
        <thead className="bg-[var(--color-primary-light)]/60 text-[var(--color-text-muted)]">
          <tr>
            {COLUMNS.map((title) => (
              <th key={title} scope="col" className="px-4 py-2.5 font-medium">
                {title}
              </th>
            ))}
            <th scope="col" className="px-4 py-2.5">
              <span className="sr-only">Détail</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)] tabular-nums">
          {rows.map((row) => (
            <tr key={row.teacher}>
              <th scope="row" className="px-4 py-3.5 font-semibold">
                {row.name}
              </th>
              <td className="px-4 py-3.5 text-[var(--color-text-muted)]">
                {row.hourly_rate === null ? 'Non défini' : formatMoney(row.hourly_rate)}
              </td>
              <td className="px-4 py-3.5">{hoursShort(row.pending_minutes)}</td>
              <td className="px-4 py-3.5">{hoursShort(row.validated_minutes)}</td>
              <td className="px-4 py-3.5">{formatMoney(row.validated_amount)}</td>
              <td className="px-4 py-3.5 text-[var(--color-text-muted)]">
                {row.paid_at
                  ? `Payé le ${dayAndMonth(toIsoDate(new Date(row.paid_at)))}`
                  : 'Non payé'}
              </td>
              <td className="px-4 py-3.5 text-right">
                <Link
                  to={hoursPath(row.teacher, month)}
                  aria-label={`Voir les heures de ${row.name}`}
                  className="text-action text-[var(--color-primary)] underline underline-offset-4"
                >
                  Voir les heures
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
