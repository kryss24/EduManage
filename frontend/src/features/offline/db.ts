import type { GradeStep } from '../../api/types/schoolSettings'
import type { AuthSchool, AuthSession, OpenedSpace } from '../../types/auth'

/** Durée de vie des données d'élèves sur l'appareil. */
export const OFFLINE_TTL_MS = 24 * 60 * 60 * 1000

export interface OfflineRow {
  student: string
  name: string
  matricule: string
  value: number | null
  updated_at: string | null
}

export interface OfflineEdit {
  value: number | null
  /** Version de la note serveur que l'enseignant avait sous les yeux. */
  base_updated_at: string | null
}

export interface OfflineConflict {
  student: string
  code: 'newer_value' | 'sequence_locked' | 'rejected'
  message?: string
  local_value: number | null
  server_value: number | null
  server_updated_at: string | null
}

/** Lot figé au premier envoi : un nouvel essai renvoie exactement la même chose. */
export interface OfflineBatch {
  idempotency_key: string
  edits: Record<string, OfflineEdit>
  attempts: number
  next_attempt_at: number
}

export interface OfflineGrid {
  key: string
  owner: string
  /** École de la grille : ses notes ne partent jamais ailleurs. */
  school: AuthSchool | null
  subject: { id: string; name: string; coefficient: number }
  classroom_name: string
  sequence: { id: string; number: number }
  grade_step?: GradeStep
  rows: OfflineRow[]
  edits: Record<string, OfflineEdit>
  conflicts: OfflineConflict[]
  batch: OfflineBatch | null
  expires_at: number
}

interface OfflineProfile {
  id: 'current'
  session: AuthSession
  expires_at: number
}

interface Owned {
  id?: string
  key?: string
  owner: string
  state?: string
}

const DB_NAME = 'edumanage-hors-ligne'
const CHANGED = 'changed'

const listeners = new Set<() => void>()
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB_NAME)
channel?.addEventListener('message', () => listeners.forEach((listener) => listener()))

/** Prévient cet onglet et les autres que les données locales ont changé. */
export function notifyChange() {
  listeners.forEach((listener) => listener())
  channel?.postMessage(CHANGED)
}

export function onOfflineChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

type StoreName = 'grids' | 'profile' | 'weeks' | 'records' | 'drafts'

const KEYS: Record<StoreName, string> = {
  grids: 'key',
  profile: 'id',
  weeks: 'key',
  records: 'id',
  drafts: 'key',
}

export async function withStore<T>(
  name: StoreName,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const opening = indexedDB.open(DB_NAME, 2)
  opening.onupgradeneeded = () => {
    for (const [store, keyPath] of Object.entries(KEYS)) {
      if (!opening.result.objectStoreNames.contains(store)) {
        opening.result.createObjectStore(store, { keyPath })
      }
    }
  }
  const db = await request(opening)
  try {
    const transaction = db.transaction(name, mode)
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
    })
    done.catch(() => undefined)
    const result = await run(transaction.objectStore(name))
    await done
    return result
  } finally {
    db.close()
  }
}

export function gridKey(owner: string, subjectId: string, sequenceId: string): string {
  return `${owner}:${subjectId}:${sequenceId}`
}

/** Grilles non expirées ; celles qui ont dépassé leur durée de vie sont effacées au passage. */
export async function listGrids(owner: string, now = Date.now()): Promise<OfflineGrid[]> {
  if (typeof indexedDB === 'undefined') return []
  return withStore('grids', 'readwrite', async (store) => {
    const all = await request(store.getAll() as IDBRequest<OfflineGrid[]>)
    all.filter((g) => g.expires_at <= now).forEach((g) => store.delete(g.key))
    return all.filter((g) => g.expires_at > now && g.owner === owner)
  })
}

export async function saveGrid(grid: OfflineGrid): Promise<void> {
  await withStore('grids', 'readwrite', (store) => request(store.put(grid)))
  notifyChange()
}

/** Lecture et écriture dans la même transaction. `null` efface la grille. */
export async function updateGrid(
  key: string,
  change: (grid: OfflineGrid) => OfflineGrid | null,
): Promise<OfflineGrid | null> {
  const result = await withStore('grids', 'readwrite', async (store) => {
    const current = await request(store.get(key) as IDBRequest<OfflineGrid | undefined>)
    if (!current) return null
    const next = change(current)
    if (next) await request(store.put(next))
    else await request(store.delete(key))
    return next
  })
  notifyChange()
  return result
}

export async function deleteGrid(key: string): Promise<void> {
  await updateGrid(key, () => null)
}

let purges = 0
/** Change à chaque effacement : une écriture commencée avant une déconnexion est abandonnée. */
export const purgeCount = () => purges

/** Session de l'enseignant, pour rouvrir l'application sans réseau. Aucun jeton. */
export async function saveOfflineSession(
  session: AuthSession,
  now = Date.now(),
  lifetime = OFFLINE_TTL_MS,
  startedAt = purges,
): Promise<void> {
  const { user, school, permissions, spaces, posts } = session
  const profile: OfflineProfile = {
    id: 'current',
    session: { user, school, permissions, spaces, posts },
    expires_at: now + lifetime,
  }
  await withStore('profile', 'readwrite', async (store) => {
    if (startedAt !== purges) return
    const kept = await request(store.get('current') as IDBRequest<OfflineProfile | undefined>)
    // Une grille préparée ne raccourcit pas l'accès donné par la semaine de cours
    if (kept?.session.user.id === user.id) {
      profile.expires_at = Math.max(profile.expires_at, kept.expires_at)
    }
    await request(store.put(profile))
  })
}

export async function loadOfflineSession(now = Date.now()): Promise<AuthSession | null> {
  if (typeof indexedDB === 'undefined') return null
  return withStore('profile', 'readwrite', async (store) => {
    const profile = await request(store.get('current') as IDBRequest<OfflineProfile | undefined>)
    if (!profile) return null
    if (profile.expires_at > now) return profile.session
    await request(store.delete('current'))
    return null
  })
}

const lastSchoolKey = (owner: string) => `last-school:${owner}`

/** Dernière école ouverte par l'enseignant sur cet appareil. Reste après la déconnexion. */
export async function saveLastSchool(owner: string, school: AuthSchool): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const { id, name, currency, timezone } = school
  await withStore('profile', 'readwrite', (store) =>
    request(store.put({ id: lastSchoolKey(owner), school: { id, name, currency, timezone } })),
  )
}

export async function loadLastSchool(owner: string): Promise<AuthSchool | null> {
  if (typeof indexedDB === 'undefined') return null
  const record = await withStore('profile', 'readonly', (store) =>
    request(store.get(lastSchoolKey(owner)) as IDBRequest<{ school: AuthSchool } | undefined>),
  )
  return record?.school ?? null
}

const lastSpaceKey = (owner: string) => `last-space:${owner}`
const lastPostKey = (owner: string) => `last-post:${owner}`

/** Dernier espace ouvert sur cet appareil, et dernier poste, retrouvé en quittant l'espace parent. */
export async function saveLastSpace(owner: string, opened: OpenedSpace): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await withStore('profile', 'readwrite', async (store) => {
    await request(store.put({ id: lastSpaceKey(owner), opened }))
    if (opened.space !== 'PARENT') await request(store.put({ id: lastPostKey(owner), opened }))
  })
}

async function loadOpened(id: string): Promise<OpenedSpace | null> {
  if (typeof indexedDB === 'undefined') return null
  const record = await withStore('profile', 'readonly', (store) =>
    request(store.get(id) as IDBRequest<{ opened?: OpenedSpace } | undefined>),
  )
  return record?.opened ?? null
}

export const loadLastSpace = (owner: string) => loadOpened(lastSpaceKey(owner))

export const loadLastPost = (owner: string) => loadOpened(lastPostKey(owner))

/** Déconnexion : efface la session locale et tout ce que cette personne gardait ici. */
export async function purgeOfflineData(
  owner: string,
  { keepPending = false }: { keepPending?: boolean } = {},
): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  purges += 1
  await withStore('profile', 'readwrite', (store) => request(store.delete('current')))
  await withStore('grids', 'readwrite', async (store) => {
    const all = await request(store.getAll() as IDBRequest<OfflineGrid[]>)
    all
      .filter((g) => g.owner === owner && !(keepPending && countPending(g) > 0))
      .forEach((g) => store.delete(g.key))
  })
  for (const name of ['weeks', 'drafts', 'records'] as const) {
    await withStore(name, 'readwrite', async (store) => {
      const all = await request(store.getAll() as IDBRequest<Owned[]>)
      all
        .filter((row) => row.owner === owner && !(keepPending && row.state === 'WAITING'))
        .forEach((row) => store.delete((row.id ?? row.key)!))
    })
  }
  purges += 1
  notifyChange()
}

/** Notes saisies ici que l'école n'a pas encore, conflits compris. */
export function countPending(grid: OfflineGrid): number {
  return Object.keys(grid.edits).length + grid.conflicts.length
}
