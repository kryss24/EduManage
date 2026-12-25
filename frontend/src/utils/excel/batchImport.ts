import { getHumanErrorMessage } from '../../api/errors'

export interface ParsedImportRow<TPayload> {
  rowNumber: number
  summary: string
  payload?: TPayload
  error?: string
}

export interface ImportRowOutcome {
  rowNumber: number
  summary: string
  status: 'created' | 'error'
  message?: string
}

export interface ValidImportRow<TPayload> {
  rowNumber: number
  summary: string
  payload: TPayload
}

export async function runBatchImport<TPayload>(
  rows: ValidImportRow<TPayload>[],
  createFn: (payload: TPayload) => Promise<unknown>,
): Promise<ImportRowOutcome[]> {
  const outcomes: ImportRowOutcome[] = []
  for (const row of rows) {
    try {
      await createFn(row.payload)
      outcomes.push({
        rowNumber: row.rowNumber,
        summary: row.summary,
        status: 'created',
      })
    } catch (err) {
      outcomes.push({
        rowNumber: row.rowNumber,
        summary: row.summary,
        status: 'error',
        message: getHumanErrorMessage(err),
      })
    }
  }
  return outcomes
}
