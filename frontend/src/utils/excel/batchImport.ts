import { ApiError } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'

export interface ParsedImportRow<TPayload> {
  rowNumber: number
  summary: string
  payload?: TPayload
  error?: string
}

export interface ImportRowOutcome<TCreated = unknown> {
  rowNumber: number
  summary: string
  status: 'created' | 'error'
  message?: string
  /** Réponse du serveur, pour une ligne enregistrée */
  created?: TCreated
}

export interface ValidImportRow<TPayload> {
  rowNumber: number
  summary: string
  payload: TPayload
}

const PAUSE_MS = 15_000
const MAX_PAUSES = 8

/** Un long envoi dépasse la limite de demandes par minute : il patiente au lieu d'échouer. */
async function patiently<T>(send: () => Promise<T>): Promise<T> {
  for (let pauses = 0; ; pauses += 1) {
    try {
      return await send()
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 429 || pauses === MAX_PAUSES) throw err
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    }
  }
}

export async function runBatchImport<TPayload, TCreated>(
  rows: ValidImportRow<TPayload>[],
  createFn: (payload: TPayload) => Promise<TCreated>,
): Promise<ImportRowOutcome<TCreated>[]> {
  const outcomes: ImportRowOutcome<TCreated>[] = []
  for (const row of rows) {
    try {
      const created = await patiently(() => createFn(row.payload))
      outcomes.push({
        rowNumber: row.rowNumber,
        summary: row.summary,
        status: 'created',
        created,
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
