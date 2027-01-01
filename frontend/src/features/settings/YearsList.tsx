import type { ReactNode } from 'react'
import type { AcademicYearDto } from '../../api/generated/schema'
import type { PlanRowsDto } from '../../api/types/yearPlans'
import { formatDateFr } from '../../utils/formatters'
import { plural } from '../newYear/answers'
import { HEAD, ROWS, STACKED } from '../newYear/styles'
import { RowAction } from './RowAction'

export type YearAction =
  | 'promote'
  | 'activate'
  | 'sequences'
  | 'edit'
  | 'archive'
  | 'delete'
  | 'waive-debts'
  | 'claim-debts'

interface Props {
  years: AcademicYearDto[]
  plans: PlanRowsDto | undefined
  /** Année dont les séquences sont affichées */
  openYear: string | undefined
  isBusy: boolean
  onAction: (action: YearAction, year: AcademicYearDto) => void
}

const stateOf = (year: AcademicYearDto, active?: AcademicYearDto) =>
  year.is_active
    ? 'En cours'
    : year.is_archived
      ? 'Archivée'
      : active && year.start_date < active.start_date
        ? 'Terminée'
        : 'À venir'

export function YearsList({ years, plans, openYear, isBusy, onAction }: Props) {
  const active = years.find((year) => year.is_active)
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Années scolaires">
      <table className={`w-full text-sm sm:min-w-3xl ${STACKED}`}>
        <thead className={HEAD}>
          <tr>
            <th scope="col">Année</th>
            <th scope="col">Dates</th>
            <th scope="col">État</th>
            <th scope="col">Élèves</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className={`${ROWS} border-b border-[var(--color-ruling)]`}>
          {years.map((year) => {
            const plan = plans?.results.find((row) => row.year === year.id)
            const count = plans?.years.find((row) => row.year === year.id)?.students_count ?? 0
            const state = stateOf(year, active)
            const hasPrevious = years.some((other) => other.start_date < year.start_date)
            // Année créée à la main : le passage n'a encore jamais été commencé
            const canPromote =
              !year.is_archived &&
              (plan ? plan.waiting_count > 0 : hasPrevious && (state === 'À venir' || count === 0))
            const isPast = state === 'Terminée' || state === 'Archivée'
            const action = (name: YearAction, text: ReactNode, danger = false) => (
              <RowAction danger={danger} disabled={isBusy} onClick={() => onAction(name, year)}>
                {text}
              </RowAction>
            )
            return (
              <tr key={year.id}>
                <td className="font-semibold whitespace-nowrap">{year.label}</td>
                <td className="sm:whitespace-nowrap">
                  {formatDateFr(year.start_date)} au {formatDateFr(year.end_date)}
                </td>
                <td
                  className={`whitespace-nowrap ${year.is_active ? 'font-semibold text-[var(--color-primary)]' : ''}`}
                >
                  {state}
                </td>
                <td>
                  {plural(count, 'inscrit')}
                  {plan && plan.waiting_count > 0 && `, ${plan.waiting_count} à réinscrire`}
                </td>
                <td className="max-sm:col-span-2">
                  <div className="flex flex-wrap gap-x-4 sm:justify-end">
                    {canPromote && action('promote', 'Faire passer les élèves')}
                    {!year.is_archived && !year.is_active && action('activate', 'Activer')}
                    {action(
                      'sequences',
                      openYear === year.id
                        ? 'Masquer les séquences'
                        : year.is_archived
                          ? 'Consulter'
                          : 'Séquences',
                    )}
                    {!year.is_archived && action('edit', 'Modifier')}
                    {isPast &&
                      (year.debts_waived
                        ? action('claim-debts', 'Réclamer à nouveau les impayés')
                        : action('waive-debts', 'Ne plus réclamer les impayés'))}
                    {!year.is_archived && !year.is_active && action('archive', 'Archiver')}
                    {!year.is_archived && action('delete', 'Supprimer', true)}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
