import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction, KeyboardEvent } from 'react'
import type {
  GradeGridDto,
  GradeGridRowDto,
  GradeGridSaveResponseDto,
  GradeGridSaveInput,
} from '../../api/types/grades'
import {
  Card,
  CardHeader,
  CardTitle,
  Input,
  CardContent,
  EmptyState,
  Button,
} from '../../components/ui'
import { formatGradeNumber, GRADE_STEP, toGradeInputText } from '../../utils/gradeCalculations'
import type { GridDraftEntry } from './entryAdapter'
import { GradeEntryRow } from './GradeEntryRow'

interface GradeEntryTableProps {
  grid: GradeGridDto
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  visibleRows: GradeGridRowDto[]
  drafts: { [x: string]: GridDraftEntry }
  registerInput: (studentId: string, input: HTMLInputElement | null) => void
  handleGradeChange: (studentId: string, nextRawText: string, serverValue: number | null) => void
  handleInputKeyDown: (event: KeyboardEvent<HTMLInputElement>, visibleIdx: number) => void
  saveMutation: UseMutationResult<
    GradeGridSaveResponseDto,
    Error,
    { payload: GradeGridSaveInput; idempotencyKey: string },
    unknown
  >
}

export function GradeEntryTable({
  grid,
  search,
  setSearch,
  visibleRows,
  drafts,
  registerInput,
  handleGradeChange,
  handleInputKeyDown,
  saveMutation,
}: GradeEntryTableProps) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Liste des élèves</CardTitle>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Navigation clavier rapide : Tab, Entrée ou flèches ↑ / ↓ (notes de 0 à 20, pas de{' '}
            {formatGradeNumber(grid.grade_step ?? GRADE_STEP)}).
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Input
            label="Rechercher un élève"
            placeholder="Nom ou matricule..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </CardHeader>
      <CardContent>
        {visibleRows.length === 0 ? (
          <EmptyState
            title="Aucun élève trouvé"
            description="Aucun élève inscrit ne correspond à votre recherche."
          />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th scope="col" className="py-2 pr-3">
                    Élève
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Note (/ 20)
                  </th>
                  <th scope="col" className="py-2 pr-3 text-center">
                    Coef.
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {visibleRows.map((row, visibleIdx) => {
                  const draft = drafts[row.student]
                  const rawText = draft ? draft.rawText : toGradeInputText(row.value)
                  const rowError = draft?.clientError ?? draft?.serverError
                  const errorId = `grade-err-${row.student}`

                  return (
                    <GradeEntryRow
                      key={row.student}
                      row={row}
                      rowError={rowError}
                      registerInput={registerInput}
                      errorId={errorId}
                      rawText={rawText}
                      grid={grid}
                      handleGradeChange={handleGradeChange}
                      handleInputKeyDown={handleInputKeyDown}
                      visibleIdx={visibleIdx}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="pt-4 flex justify-end border-t border-[var(--color-border)] mt-4">
          <Button
            type="submit"
            disabled={!grid.can_edit || saveMutation.isPending}
            isLoading={saveMutation.isPending}
          >
            Enregistrer
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
