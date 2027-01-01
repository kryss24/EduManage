import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { StatementDto } from '../../api/types/payroll'
import { useAuth } from '../../auth'
import { formatMoney } from '../../utils/formatters'
import { hoursShort } from '../../utils/hours'
import { plural } from '../attendance/format'
import { StatementPanel } from './StatementPanel'
import { usePermanentsQuery } from './hooks'
import { PayrollError } from './PayrollError'

/** Cours non faits et retards des salaires fixes. Rien n'est retenu sans décision. */
export function PermanentsView({ month }: { month: string }) {
  const isDirection = useAuth().user?.role === 'SCHOOL_ADMIN'
  const { data, error } = usePermanentsQuery(month)
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  if (error) return <PayrollError error={error} />
  if (!data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement du relevé...
      </p>
    )
  }
  const chosen = data.teachers.find(({ teacher }) => teacher === selected)
  return (
    <>
      <div className={chosen ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]' : ''}>
        <StatementTable
          rows={data.teachers}
          hasDeductions={data.suggests_deductions}
          selected={chosen?.teacher}
          onSelect={(teacher) => {
            setMessage('')
            setSelected(teacher)
          }}
        />
        {chosen && (
          <StatementPanel
            key={`${chosen.teacher} ${month}`}
            month={month}
            statement={chosen}
            canDecide={isDirection && data.suggests_deductions}
            onDone={(text) => {
              setSelected(null)
              setMessage(text)
            }}
          />
        )}
      </div>
      <p aria-live="polite" className="text-sm font-medium text-[var(--color-success)]">
        {message}
      </p>
      {data.suggests_deductions ? (
        <p className="text-sm text-[var(--color-text-muted)]">
          Rien n’est retenu sans {isDirection ? 'votre accord' : 'l’accord de la direction'}.
        </p>
      ) : (
        <p className="text-sm text-[var(--color-text-muted)]">
          Aucune retenue n’est proposée.{' '}
          {isDirection && (
            <Link to="/settings?tab=hours" className="text-action text-[var(--color-primary)]">
              Changer ce réglage
            </Link>
          )}
        </p>
      )}
    </>
  )
}

interface TableProps {
  rows: StatementDto[]
  hasDeductions: boolean
  selected?: string
  onSelect: (teacher: string) => void
}

function StatementTable({ rows, hasDeductions, selected, onSelect }: TableProps) {
  const columns = [
    'Enseignant',
    'Cours non faits',
    'Retards',
    ...(hasDeductions ? ['Retenue'] : []),
  ]
  return (
    <div
      tabIndex={0}
      role="group"
      aria-label="Tableau défilant"
      className="relative overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]"
    >
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Cours non faits et retards des permanents</caption>
        <thead className="bg-[var(--color-primary-light)]/60 text-[var(--color-text-muted)]">
          <tr>
            {columns.map((title) => (
              <th
                key={title}
                scope="col"
                className={`px-4 py-2.5 font-medium ${title === 'Retenue' ? 'text-right' : ''}`}
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {rows.map((row) => {
            const isSelected = row.teacher === selected
            return (
              <tr
                key={row.teacher}
                className={
                  isSelected ? 'bg-[var(--color-primary-light)]/60 font-medium' : undefined
                }
              >
                <th scope="row" className="px-4 py-3.5 font-semibold">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelect(row.teacher)}
                    className="text-action text-left text-sm text-[var(--color-primary)]"
                  >
                    {row.name}
                  </button>
                </th>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  {row.missed_minutes ? hoursShort(row.missed_minutes) : 'Aucun'}
                </td>
                <td className="px-4 py-3.5">
                  {row.late.length
                    ? `${plural(row.late.length, 'retard')}, ${hoursShort(row.late_minutes)}`
                    : 'Aucun'}
                </td>
                {hasDeductions && (
                  <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                    {deductionCell(row)}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function deductionCell({ deduction, missed_minutes, is_paid, monthly_salary }: StatementDto) {
  if (deduction) return formatMoney(deduction)
  const isOpen = deduction === null && missed_minutes > 0 && !is_paid && monthly_salary
  return isOpen ? (
    <span className="font-medium text-[var(--color-primary)]">À décider</span>
  ) : (
    'Aucune'
  )
}
