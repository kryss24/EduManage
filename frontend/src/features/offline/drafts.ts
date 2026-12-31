import { OFFLINE_TTL_MS, request, withStore } from './db'

interface Draft<T> {
  key: string
  owner: string
  value: T
  expires_at: number
}

/** Appel commencé et pas terminé : un téléphone qui se ferme ne fait pas tout recommencer. */
export async function loadDraft<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null
  return withStore('drafts', 'readwrite', async (store) => {
    const all = await request(store.getAll() as IDBRequest<Draft<T>[]>)
    all.filter((row) => row.expires_at <= Date.now()).forEach((row) => store.delete(row.key))
    return all.find((row) => row.key === key && row.expires_at > Date.now())?.value ?? null
  })
}

export async function saveDraft<T>(key: string, owner: string, value: T): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const row: Draft<T> = { key, owner, value, expires_at: Date.now() + OFFLINE_TTL_MS }
  await withStore('drafts', 'readwrite', (store) => request(store.put(row)))
}

export async function deleteDraft(key: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await withStore('drafts', 'readwrite', (store) => request(store.delete(key)))
}
