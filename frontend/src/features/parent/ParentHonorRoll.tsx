import type { ChildHonorRollDto } from '../../api/types/honorRolls'
import type { ParentChildResultsDto } from '../../api/types/parent'
import { ofPeriod, periodLabel } from '../../config/honorPeriods'
import { formatAverage } from '../honorRolls/design'

/** Tableau d'honneur dont la période contient la séquence affichée. */
const isShown = (roll: ChildHonorRollDto, results: ParentChildResultsDto) =>
  roll.academic_year === results.child.academic_year &&
  roll.sequence_numbers.includes(results.selected_sequence?.number ?? 0)

export function HonorRollBox({ results }: { results: ParentChildResultsDto }) {
  const rolls = results.honor_rolls.filter((roll) => isShown(roll, results))
  if (rolls.length === 0) return null
  return (
    <section
      aria-labelledby="honor-roll-title"
      className="mt-5 space-y-1 rounded-lg border border-[var(--color-border)] bg-[#eff4ff] p-3.5"
    >
      <h2
        id="honor-roll-title"
        className="font-cursive text-lg leading-relaxed text-[var(--color-primary)]"
      >
        Tableau d’honneur
      </h2>
      {rolls.map((roll) => (
        <p key={roll.period}>
          {results.child.first_name} est au tableau d’honneur {ofPeriod(roll.period)} avec{' '}
          {formatAverage(roll.average)}.
        </p>
      ))}
      <p className="text-sm text-[var(--color-text-muted)]">Le document est remis par l’école.</p>
    </section>
  )
}

export function OtherHonorRolls({ results }: { results: ParentChildResultsDto }) {
  // Ceux d'une autre année se lisent en choisissant cette année
  const others = results.honor_rolls.filter(
    (roll) => roll.academic_year === results.child.academic_year && !isShown(roll, results),
  )
  if (others.length === 0) return null
  return (
    <section
      aria-labelledby="other-honor-rolls"
      className="mt-6 flex items-start justify-between gap-4 border-t border-[var(--color-ruling)] pt-3 text-sm"
    >
      <h2 id="other-honor-rolls" className="text-sm font-normal text-[var(--color-text-muted)]">
        Autres tableaux d’honneur
      </h2>
      <ul className="space-y-1 text-right font-medium text-[var(--color-primary)]">
        {others.map((roll) => (
          <li key={`${roll.academic_year}-${roll.period}`}>
            {roll.classroom_name}, {periodLabel(roll.period).toLowerCase()},{' '}
            {formatAverage(roll.average)}
          </li>
        ))}
      </ul>
    </section>
  )
}
