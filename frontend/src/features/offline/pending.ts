import { countPending, listGrids, type OfflineGrid } from './db'
import { listRecords, type OfflineRecord } from './records'
import { useOfflineRecords } from './useOfflineAttendance'
import { useOfflineGrids } from './useOfflineGrids'

/** Ce que l'école n'a pas encore reçu. */
export interface Pending {
  grades: number
  records: number
}

const total = (grids: OfflineGrid[], records: OfflineRecord[]): Pending => ({
  grades: grids.reduce((sum, grid) => sum + countPending(grid), 0),
  records: records.filter((record) => record.state === 'WAITING').length,
})

export function usePending(): Pending {
  return total(useOfflineGrids(), useOfflineRecords())
}

export async function readPending(owner: string): Promise<Pending> {
  return total(await listGrids(owner), await listRecords(owner))
}

/** « 2 notes et 1 appel ou pointage » */
export function pendingText({ grades, records }: Pending): string {
  return [
    grades && `${grades} note${grades > 1 ? 's' : ''}`,
    records && (records > 1 ? `${records} appels ou pointages` : '1 appel ou pointage'),
  ]
    .filter(Boolean)
    .join(' et ')
}
