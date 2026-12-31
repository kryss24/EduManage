import { apiDownload } from '../../api/client'
import type { OfflineWeekDto } from '../../api/types/badges'
import type { AuthSchool, AuthSession } from '../../types/auth'
import { notifyChange, purgeCount, request, saveOfflineSession, withStore } from './db'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const AT_ONCE = 4

/** Classes, cartes et photos de l'enseignant, gardées jusqu'à la déconnexion ou sept jours. */
export interface OfflineWeek {
  key: string
  owner: string
  school: AuthSchool
  week: OfflineWeekDto
  /** `{adresse de la photo: image}` */
  photos: Record<string, string>
  offset: number
  expires_at: number
}

const weekKey = (owner: string, school: string) => `${owner}:${school}`

export async function loadWeek(owner: string, school: string): Promise<OfflineWeek | null> {
  if (typeof indexedDB === 'undefined') return null
  const kept = await withStore('weeks', 'readonly', (store) =>
    request(store.get(weekKey(owner, school)) as IDBRequest<OfflineWeek | undefined>),
  )
  return kept && kept.expires_at > Date.now() ? kept : null
}

const asDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

/** Une photo déjà gardée n'est pas téléchargée deux fois : son adresse change avec elle. */
async function loadPhotos(urls: string[], kept: Record<string, string>) {
  const photos: Record<string, string> = {}
  const missing: string[] = []
  for (const url of urls) {
    if (kept[url]) photos[url] = kept[url]
    else if (url.startsWith('/api/')) missing.push(url)
    else photos[url] = url
  }
  const next = async () => {
    for (let url = missing.pop(); url; url = missing.pop()) {
      const image = await apiDownload(url.slice('/api'.length)).catch(() => null)
      // Sans image, les initiales suffisent
      if (image) photos[url] = await asDataUrl(image.blob)
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, next))
  return photos
}

/** Les noms d'abord : l'appel doit marcher même si le réseau tombe pendant les photos. */
export async function keepWeek(week: OfflineWeekDto, session: AuthSession): Promise<void> {
  const { user, school } = session
  if (!school || typeof indexedDB === 'undefined') return
  const now = Date.now()
  const startedAt = purgeCount()
  const before = await loadWeek(user.id, school.id)
  const row: OfflineWeek = {
    key: weekKey(user.id, school.id),
    owner: user.id,
    school,
    week,
    photos: before?.photos ?? {},
    offset: Date.parse(week.server_time) - now,
    expires_at: now + WEEK_MS,
  }
  // Déconnexion entre-temps : rien ne doit revenir sur l'appareil
  const save = () =>
    withStore('weeks', 'readwrite', async (store) => {
      if (startedAt === purgeCount()) await request(store.put(row))
    })
  await saveOfflineSession(session, now, WEEK_MS, startedAt)
  await save()
  notifyChange()
  const urls = week.classrooms.flatMap(({ pupils }) => pupils.flatMap((p) => p.photo_url ?? []))
  row.photos = await loadPhotos([...new Set(urls)], row.photos)
  await save()
  notifyChange()
}
