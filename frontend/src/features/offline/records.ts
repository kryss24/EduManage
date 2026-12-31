import { isRefused } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import { closeRollCall } from '../../api/resources/attendance'
import { checkIn } from '../../api/resources/checkIns'
import type { RollCallInput } from '../../api/types/attendance'
import type { AuthSchool } from '../../types/auth'
import { toIsoDate } from '../../utils/week'
import { notifyChange, request, withStore } from './db'
import { retryDelay } from './retry'

type Action =
  { kind: 'ROLL_CALL'; body: RollCallInput } | { kind: 'ARRIVAL'; body: { code: string } }

/** Appel ou arrivée noté ici. `id` sert de clé : le serveur ignore un second envoi. */
export type OfflineRecord = Action & {
  id: string
  owner: string
  school: AuthSchool
  /** Heure du geste, corrigée avec celle du serveur */
  at: string
  /** Écart avec le serveur lors du dernier passage du réseau, en millisecondes */
  offset: number
  text: string
  state: 'WAITING' | 'REFUSED' | 'SENT'
  message?: string
  attempts: number
  next_attempt_at: number
}

export const newRecord = (
  fields: Action & Pick<OfflineRecord, 'id' | 'owner' | 'school' | 'at' | 'offset' | 'text'>,
  state: OfflineRecord['state'] = 'WAITING',
): OfflineRecord => ({ ...fields, state, attempts: 0, next_attempt_at: 0 })

/** Un envoi réussi reste affiché jusqu'au soir ; un envoi en attente n'expire jamais ici. */
export async function listRecords(owner: string, now = new Date()): Promise<OfflineRecord[]> {
  if (typeof indexedDB === 'undefined') return []
  return withStore('records', 'readwrite', async (store) => {
    const all = await request(store.getAll() as IDBRequest<OfflineRecord[]>)
    const isOver = (record: OfflineRecord) =>
      record.state === 'SENT' && toIsoDate(new Date(record.at)) !== toIsoDate(now)
    all.filter(isOver).forEach((record) => store.delete(record.id))
    return all
      .filter((record) => record.owner === owner && !isOver(record))
      .sort((a, b) => a.at.localeCompare(b.at))
  })
}

export async function saveRecord(record: OfflineRecord): Promise<void> {
  await withStore('records', 'readwrite', (store) => request(store.put(record)))
  notifyChange()
}

export async function deleteRecord(id: string): Promise<void> {
  await withStore('records', 'readwrite', (store) => request(store.delete(id)))
  notifyChange()
}

async function sendRecord(record: OfflineRecord): Promise<void> {
  const phone_time = {
    at: record.at,
    sent_at: new Date(Date.now() + record.offset).toISOString(),
  }
  if (record.kind === 'ROLL_CALL') {
    await closeRollCall({ ...record.body, phone_time }, record.id, record.school.id)
  } else {
    await checkIn({ ...record.body, phone_time }, record.school.id)
  }
}

/** Renvoie `true` si le serveur a répondu. L'ordre des gestes est gardé. */
export async function syncRecords(owner: string, force: boolean): Promise<boolean> {
  let answered = false
  for (const record of await listRecords(owner)) {
    if (record.state !== 'WAITING' || (!force && record.next_attempt_at > Date.now())) continue
    try {
      await sendRecord(record)
      await saveRecord({ ...record, state: 'SENT' })
      answered = true
    } catch (error) {
      if (isRefused(error)) {
        await saveRecord({ ...record, state: 'REFUSED', message: getHumanErrorMessage(error) })
        answered = true
        continue
      }
      const attempts = record.attempts + 1
      await saveRecord({
        ...record,
        attempts,
        next_attempt_at: Date.now() + retryDelay(attempts),
      })
      return answered
    }
  }
  return answered
}
