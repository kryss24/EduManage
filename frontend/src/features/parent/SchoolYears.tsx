import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentChildDto, ParentChildResultsDto } from '../../api/types/parent'
import { Alert } from '../../components/ui'
import { formatDateFr, formatMoney } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useStudentTuitionStatusQuery } from '../payments/hooks'
import { LINK_CLASS } from './linkClass'
import { Receipts } from './ParentMoney'
import { SheetLoading } from './ParentSheet'

const BOX = 'mt-5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4'

interface Props {
  results: ParentChildResultsDto
  /** L'enfant dans son année actuelle */
  child: ParentChildDto
}

/** Choix de l'année, dès que l'enfant en a plusieurs dans l'école. */
export function YearChoice({
  results,
  child,
  onChange,
}: Props & { onChange: (year: string) => void }) {
  const shown = results.child.academic_year
  const isPast = shown !== child.academic_year
  if (results.years.length < 2) return null
  return (
    <div className="mt-3">
      <label htmlFor="parent-results-year" className="sr-only">
        Année scolaire
      </label>
      <select
        id="parent-results-year"
        value={shown}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
      >
        {results.years.map(({ id, label, classroom_name }) => (
          <option key={id} value={id}>
            {label}, {classroom_name}
          </option>
        ))}
      </select>
      {isPast && (
        <p className="mt-2 text-sm text-[var(--color-text-muted)]">
          Année terminée. {child.first_name} est maintenant en {child.classroom_name}.
        </p>
      )}
    </div>
  )
}

function decision({ outcome, next_classroom_name }: NonNullable<ParentChildResultsDto['annual']>) {
  if (outcome === 'LEAVES') return 'Scolarité terminée dans l’école'
  if (!next_classroom_name) return null
  if (outcome === 'ADMITTED') return `Passe en ${next_classroom_name}`
  return outcome === 'REPEATS' ? `Redouble en ${next_classroom_name}` : null
}

/** Moyenne des six séquences, puis la classe suivante quand la nouvelle année a commencé. */
export function AnnualResult({ results }: { results: ParentChildResultsDto }) {
  if (!results.annual) return null
  const next = decision(results.annual)
  return (
    <section aria-label="Résultat de l’année" className={BOX}>
      <p className="text-lg font-bold">
        {formatGradeNumber(results.annual.average)} de moyenne annuelle
      </p>
      {next && <p className="text-sm text-[var(--color-text-muted)]">{next}</p>}
    </section>
  )
}

/** Ce qui reste dû pour une année passée. */
export function PastTuition({ results, child }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const year = results.years.find(({ id }) => id === results.child.academic_year)
  if (!year || year.id === child.academic_year || year.remaining_amount === 0) return null
  return (
    <section aria-label={`Pension ${year.label}`} className={BOX}>
      <p className="text-sm">
        Pension {year.label} : il reste {formatMoney(year.remaining_amount)} à payer.
      </p>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className={`${LINK_CLASS} min-h-11`}
      >
        {isOpen ? 'Masquer le détail' : 'Voir le détail'}
      </button>
      {isOpen && <PastInstallments child={results.child} />}
    </section>
  )
}

function PastInstallments({ child }: { child: ParentChildDto }) {
  const { data, error } = useStudentTuitionStatusQuery(
    child.student_id,
    child.academic_year,
    true,
    child.school,
  )
  if (error) return <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>
  if (!data) return <SheetLoading>Chargement de la pension...</SheetLoading>
  return (
    <>
      <ul className="mb-3 divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
        {data.installments.map((row) => (
          <li key={row.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
            <span>
              {row.label}
              <span className="block text-xs text-[var(--color-text-muted)]">
                Avant le {formatDateFr(row.due_date)}
              </span>
            </span>
            <span className="text-right tabular-nums">
              {row.remaining_amount > 0 ? `Reste ${formatMoney(row.remaining_amount)}` : 'Payée'}
            </span>
          </li>
        ))}
      </ul>
      <Receipts child={child} />
    </>
  )
}
