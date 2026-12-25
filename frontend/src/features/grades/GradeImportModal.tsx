import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type {
  GradeGridDto,
  GradeGridRowDto,
  GradeGridSaveResponseDto,
  GradeGridSaveInput,
} from '../../api/types/grades'
import { ExcelImportModal } from '../../components/ui'
import { formatGradeNumber, GRADE_STEP } from '../../utils/gradeCalculations'
import { GRADES_IMPORT_TEMPLATE, parseGradeExcelRow } from './excelTemplate'
import { createIdempotencyKey } from '../../utils/idempotencyKey'

interface GradeImportModalProps {
  importOpen: boolean
  setImportOpen: Dispatch<SetStateAction<boolean>>
  grid: GradeGridDto
  rows: GradeGridRowDto[]
  saveMutation: UseMutationResult<
    GradeGridSaveResponseDto,
    Error,
    { payload: GradeGridSaveInput; idempotencyKey: string },
    unknown
  >
  setFeedback: Dispatch<SetStateAction<string | null>>
}

export function GradeImportModal({
  importOpen,
  setImportOpen,
  grid,
  rows,
  saveMutation,
  setFeedback,
}: GradeImportModalProps) {
  return (
    <ExcelImportModal
      isOpen={importOpen}
      onClose={() => setImportOpen(false)}
      title={`Importer des notes — ${grid.subject.name}`}
      description={`Téléchargez le modèle, saisissez les matricules et notes sur 20 (pas de ${formatGradeNumber(grid.grade_step ?? GRADE_STEP)}).`}
      template={GRADES_IMPORT_TEMPLATE}
      parseRow={(values, rowNumber) => parseGradeExcelRow(values, rowNumber, rows, grid.grade_step)}
      importRows={async (validRows) => {
        const response = await saveMutation.mutateAsync({
          payload: {
            subject: grid.subject.id,
            sequence: grid.sequence.id,
            grades: validRows.map((r) => r.payload),
          },
          idempotencyKey: createIdempotencyKey('grade'),
        })
        const outcomeMap = new Map(response.results.map((r) => [r.student, r]))
        return validRows.map((row) => {
          const out = outcomeMap.get(row.payload.student)
          if (out?.status === 'saved') {
            return { rowNumber: row.rowNumber, summary: row.summary, status: 'created' as const }
          }
          return {
            rowNumber: row.rowNumber,
            summary: row.summary,
            status: 'error' as const,
            message: out?.error ?? 'Erreur lors de l’import de la note.',
          }
        })
      }}
      onCompleted={(count) => {
        if (count > 0) {
          setFeedback(`${count} note${count > 1 ? 's' : ''} importée${count > 1 ? 's' : ''}.`)
        }
      }}
    />
  )
}
