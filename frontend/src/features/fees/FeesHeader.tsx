import type { Dispatch, SetStateAction } from 'react'
import type { FeeYearSummaryDto, FeeOverviewDto } from '../../api/types/fees'
import { Button } from '../../components/ui'
import type { FeeEditor } from './useFeeEditor'

interface FeesHeaderProps {
  availableYears: FeeYearSummaryDto[]
  selectedYearId: string
  overview: FeeOverviewDto | undefined
  setSelectedYearId: Dispatch<SetStateAction<string>>
  setSelectedClassroomId: Dispatch<SetStateAction<string>>
  editor: FeeEditor
  editable: boolean
  setImportOpen: Dispatch<SetStateAction<boolean>>
}

export function FeesHeader({
  availableYears,
  selectedYearId,
  overview,
  setSelectedYearId,
  setSelectedClassroomId,
  editor,
  editable,
  setImportOpen,
}: FeesHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-[var(--color-brand-navy)]">
          Configuration des pensions
        </h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          Définissez les montants annuels et les tranches de paiement en FCFA pour chaque classe.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {availableYears.length > 0 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="fees-year-select"
              className="text-sm font-medium text-[var(--color-text)]"
            >
              Année
            </label>
            <select
              id="fees-year-select"
              value={selectedYearId || overview?.academic_year || ''}
              onChange={(e) => {
                setSelectedYearId(e.target.value)
                setSelectedClassroomId('')
                editor.setDraftsByClassroom({})
                editor.setFormError(null)
              }}
              className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {availableYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                  {y.is_active ? ' (active)' : y.is_archived ? ' (archivée)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {editable && (
          <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
            Importer (Excel)
          </Button>
        )}
      </div>
    </div>
  )
}
