import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { SequenceDto, AcademicYearDto } from '../../api/generated/schema'
import type { PaginatedResponse } from '../../api/pagination'
import { Button } from '../../components/ui'
import { formatDateFr } from '../../utils/formatters'
import { RowAction } from './RowAction'
import type { SequenceWizard } from './useSequenceWizard'

interface SequencesTableProps {
  sequencesQuery: UseQueryResult<PaginatedResponse<SequenceDto>, Error>
  sequences: SequenceDto[]
  selectedYearForSeqs: AcademicYearDto
  wizard: SequenceWizard
  setActionError: Dispatch<SetStateAction<string | null>>
  setConfirmAction: Dispatch<
    SetStateAction<
      | { type: 'delete-year'; year: AcademicYearDto }
      | { type: 'archive-year'; year: AcademicYearDto }
      | { type: 'delete-sequence'; seq: SequenceDto }
      | null
    >
  >
}

export function SequencesTable({
  sequencesQuery,
  sequences,
  selectedYearForSeqs,
  wizard,
  setActionError,
  setConfirmAction,
}: SequencesTableProps) {
  return (
    <div>
      {sequencesQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]">Chargement des séquences...</p>
      ) : sequences.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-[var(--color-text-muted)]">
            Aucune séquence configurée pour cette année.
          </p>
          {!selectedYearForSeqs.is_archived && (
            <Button size="sm" onClick={() => wizard.openWizard(selectedYearForSeqs)}>
              Générer les 6 séquences
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
          <table className="w-full text-sm text-left">
            <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
              <tr>
                <th className="py-2 pr-4">Séquence</th>
                <th className="py-2 pr-4">Trimestre</th>
                <th className="py-2 pr-4">Début</th>
                <th className="py-2 pr-4">Fin</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-ruling)]">
              {sequences.map((seq) => (
                <tr key={seq.id}>
                  <td className="py-2.5 pr-4 font-medium">Séquence {seq.number}</td>
                  <td className="py-2.5 pr-4">{seq.trimester}</td>
                  <td className="py-2.5 pr-4">{formatDateFr(seq.start_date)}</td>
                  <td className="py-2.5 pr-4">{formatDateFr(seq.end_date)}</td>
                  <td className="py-2.5 text-right">
                    <RowAction
                      danger
                      disabled={selectedYearForSeqs.is_archived}
                      onClick={() => {
                        setActionError(null)
                        setConfirmAction({ type: 'delete-sequence', seq })
                      }}
                    >
                      Supprimer
                    </RowAction>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
