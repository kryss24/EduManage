import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { AcademicYearDto, SequenceDto } from '../../api/generated/schema'
import { StatusText, Button } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'
import { RowAction } from './RowAction'
import type { SequenceWizard } from './useSequenceWizard'
import type { YearForm } from './useYearForm'

interface YearsListProps {
  years: AcademicYearDto[]
  setSelectedYearForSeqs: Dispatch<SetStateAction<AcademicYearDto | null>>
  selectedYearForSeqs: AcademicYearDto | null
  wizard: SequenceWizard
  activateYear: UseMutationResult<AcademicYearDto, Error, string, unknown>
  handleActivate: (year: AcademicYearDto) => Promise<void>
  setActionError: Dispatch<SetStateAction<string | null>>
  setConfirmAction: Dispatch<
    SetStateAction<
      | { type: 'delete-year'; year: AcademicYearDto }
      | { type: 'archive-year'; year: AcademicYearDto }
      | { type: 'delete-sequence'; seq: SequenceDto }
      | null
    >
  >
  yearForm: YearForm
}

export function YearsList({
  years,
  setSelectedYearForSeqs,
  selectedYearForSeqs,
  wizard,
  activateYear,
  handleActivate,
  setActionError,
  setConfirmAction,
  yearForm,
}: YearsListProps) {
  return (
    <div className="divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
      {years.map((year) => {
        const readOnly = year.is_archived
        return (
          <div
            key={year.id}
            className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--color-text)]">{year.label}</span>
                {year.is_active && <StatusText tone="success">Active</StatusText>}
                {year.is_archived && <StatusText tone="neutral">Archivée</StatusText>}
              </div>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                Du {formatDateFr(year.start_date)} au {formatDateFr(year.end_date)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4">
              <RowAction
                onClick={() =>
                  setSelectedYearForSeqs(selectedYearForSeqs?.id === year.id ? null : year)
                }
              >
                {selectedYearForSeqs?.id === year.id ? 'Masquer séquences' : 'Séquences'}
              </RowAction>

              {!readOnly && (
                <RowAction onClick={() => wizard.openWizard(year)}>
                  Générer les 6 séquences
                </RowAction>
              )}

              {!readOnly && !year.is_active && (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={activateYear.isPending}
                  onClick={() => void handleActivate(year)}
                >
                  Activer
                </Button>
              )}

              {!readOnly && !year.is_active && (
                <RowAction
                  onClick={() => {
                    setActionError(null)
                    setConfirmAction({ type: 'archive-year', year })
                  }}
                >
                  Archiver
                </RowAction>
              )}

              {!readOnly && (
                <RowAction onClick={() => yearForm.openEditYear(year)}>Modifier</RowAction>
              )}

              {!readOnly && (
                <RowAction
                  danger
                  onClick={() => {
                    setActionError(null)
                    setConfirmAction({ type: 'delete-year', year })
                  }}
                >
                  Supprimer
                </RowAction>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
