import type { GradeEntry, GradeGridRowDto } from '../../api/types/grades'
import { parseGradeInput, toGradeInputText } from '../../utils/gradeCalculations'

export interface GridDraftEntry extends GradeEntry {
  rawText: string
  dirty: boolean
  clientError?: string
  serverError?: string
}

export function buildDraftMapFromGridRows(rows: GradeGridRowDto[]): Record<string, GridDraftEntry> {
  const map: Record<string, GridDraftEntry> = {}
  for (const row of rows) {
    map[row.student] = {
      studentId: row.student,
      value: row.value,
      updatedAt: row.updated_at,
      rawText: toGradeInputText(row.value),
      dirty: false,
    }
  }
  return map
}

export function updateDraftEntry(
  current: GridDraftEntry,
  nextRawText: string,
  serverValue: number | null,
  step?: number,
): GridDraftEntry {
  const parsed = parseGradeInput(nextRawText, step)
  const effectiveValue = parsed.valid ? parsed.value : current.value
  const dirty = !parsed.valid || effectiveValue !== serverValue
  return {
    studentId: current.studentId,
    updatedAt: current.updatedAt,
    rawText: nextRawText,
    value: parsed.valid ? parsed.value : null,
    dirty,
    clientError: parsed.valid ? undefined : parsed.error,
    serverError: undefined,
  }
}
