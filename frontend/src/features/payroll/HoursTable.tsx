import { useEffect, useRef } from 'react'
import type { HourDto } from '../../api/types/payroll'
import { hoursShort } from '../../utils/hours'
import { dayText, STATUS_LABELS } from './format'

interface Props {
  rows: HourDto[]
  selected?: string
  onSelect: (id: string) => void
  /** Cours cochés ; absent : rien à cocher dans cette liste */
  ticked?: ReadonlySet<string>
  onTick: (ids: string[], isTicked: boolean) => void
}

const CHECKBOX = 'block size-5 accent-[var(--color-primary)]'
const CELL = 'px-3 py-3'

export function HoursTable({ rows, selected, onSelect, ticked, onTick }: Props) {
  const everything = useRef<HTMLInputElement>(null)
  const isPartial = Boolean(ticked && ticked.size > 0 && ticked.size < rows.length)
  useEffect(() => {
    if (everything.current) everything.current.indeterminate = isPartial
  }, [isPartial])
  const columns = ['Jour', 'Cours', 'Pointage', 'Appel', 'Durée', ...(ticked ? [] : ['État'])]
  return (
    <div
      tabIndex={0}
      role="group"
      aria-label="Tableau défilant"
      className="relative overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]"
    >
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Cours du mois</caption>
        <thead className="bg-[var(--color-primary-light)]/60 text-[var(--color-text-muted)]">
          <tr>
            {ticked && (
              <th scope="col" className={CELL}>
                <input
                  ref={everything}
                  type="checkbox"
                  aria-label="Tous les cours"
                  checked={ticked.size === rows.length}
                  onChange={(event) =>
                    onTick(
                      rows.map(({ id }) => id),
                      event.target.checked,
                    )
                  }
                  className={CHECKBOX}
                />
              </th>
            )}
            {columns.map((title) => (
              <th key={title} scope="col" className={`${CELL} font-medium`}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {rows.map((row) => {
            const isSelected = row.id === selected
            const course = `${row.subject_name}, ${row.classroom_name}`
            const moment = `${dayText(row.date)}, ${row.start_time}`
            return (
              <tr
                key={row.id}
                className={
                  isSelected ? 'bg-[var(--color-primary-light)]/60 font-medium' : undefined
                }
              >
                {ticked && (
                  <td className={CELL}>
                    <input
                      type="checkbox"
                      aria-label={`${course}, ${moment}`}
                      checked={ticked.has(row.id)}
                      onChange={(event) => onTick([row.id], event.target.checked)}
                      className={CHECKBOX}
                    />
                  </td>
                )}
                <td className={`${CELL} min-w-36 tabular-nums`}>{moment}</td>
                <td className={`${CELL} min-w-36`}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Voir ${course}, ${moment}`}
                    onClick={() => onSelect(row.id)}
                    className="text-action text-left text-sm text-[var(--color-primary)]"
                  >
                    {course}
                  </button>
                </td>
                <td className={`${CELL} tabular-nums`}>{arrivalCell(row)}</td>
                <td className={`${CELL} whitespace-nowrap`}>
                  {row.roll_call_at ? 'Terminé' : 'Non fait'}
                </td>
                <td className={`${CELL} whitespace-nowrap tabular-nums`}>
                  {hoursShort(row.minutes)}
                </td>
                {!ticked && <td className={`${CELL} whitespace-nowrap`}>{stateCell(row)}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function arrivalCell({ arrived_at, late_minutes, cause }: HourDto): string {
  if (!arrived_at) return cause === 'ABSENT' ? 'Absent' : 'Aucun'
  return late_minutes ? `${arrived_at}, en retard` : arrived_at
}

function stateCell({ status, is_paid, correction }: HourDto): string {
  if (correction) return correction.minutes < 0 ? 'Payée en trop' : 'À ajouter'
  return is_paid && status === 'VALIDATED' ? 'Payée' : STATUS_LABELS[status]
}
