import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction, FormEvent } from 'react'
import type {
  GradeGridDto,
  GradeGridSaveResponseDto,
  GradeGridSaveInput,
} from '../../api/types/grades'
import { Button } from '../../components/ui'
import type { OfflineGrid } from '../offline/db'
import { PrepareOfflineButton } from '../offline/PrepareOfflineButton'

interface GradeEntryHeaderProps {
  requestBack: () => void
  grid: GradeGridDto | undefined
  serverGrid: GradeGridDto | undefined
  localGrid: OfflineGrid | undefined
  isOnline: boolean
  setImportOpen: Dispatch<SetStateAction<boolean>>
  saveMutation: UseMutationResult<
    GradeGridSaveResponseDto,
    Error,
    { payload: GradeGridSaveInput; idempotencyKey: string },
    unknown
  >
  handleSave: (event: FormEvent) => Promise<void>
}

export function GradeEntryHeader({
  requestBack,
  grid,
  serverGrid,
  localGrid,
  isOnline,
  setImportOpen,
  saveMutation,
  handleSave,
}: GradeEntryHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <button
          type="button"
          onClick={requestBack}
          className="text-sm font-medium text-[var(--color-primary)] hover:underline"
        >
          ← Retour aux notes
        </button>
        <h1 className="mt-2 text-2xl font-bold text-[var(--color-text)]">
          {grid ? `Saisie des notes — ${grid.subject.name}` : 'Grille de saisie des notes'}
        </h1>
        {grid && (
          <p className="text-sm text-[var(--color-text-muted)]">
            Classe {grid.subject.classroom_name} · Coefficient {grid.subject.coefficient} ·{' '}
            {grid.subject.teacher_name
              ? `${grid.subject.teacher_name} (${grid.subject.teacher_section})`
              : 'version gardée sur cet appareil'}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {serverGrid?.can_edit && !localGrid && isOnline && (
          <PrepareOfflineButton grid={serverGrid} />
        )}
        {grid?.can_edit && isOnline && (
          <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
            Importer (Excel)
          </Button>
        )}
        <Button
          type="button"
          disabled={!grid?.can_edit || saveMutation.isPending}
          isLoading={saveMutation.isPending}
          onClick={(e) => void handleSave(e)}
        >
          Enregistrer
        </Button>
      </div>
    </div>
  )
}
