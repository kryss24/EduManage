import { cleanupOutdatedCaches, PrecacheController, PrecacheRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: { url: string; revision: string | null }[]
}

/*
 * Seuls les fichiers de l'application sont mis en cache. Aucune route ne concerne `/api/` :
 * ses réponses contiennent des données d'élèves mineurs et ne doivent jamais être conservées ici.
 */
const precache = new PrecacheController()
precache.addToCacheList(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new PrecacheRoute(precache))
registerRoute(
  new NavigationRoute(precache.createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }),
)

const isDemo = import.meta.env.MODE === 'demo'
/** Laisse la page se charger avant de remplir le cache. */
const DEMO_CACHE_DELAY_MS = 5_000

self.addEventListener('install', (event) => {
  // La démo ne peut pas se connecter avant l'activation : à la première visite, elle n'attend pas
  // la centaine de fichiers du cache, téléchargés un par un.
  if (!isDemo || self.registration.active) void precache.install(event)
})
self.addEventListener('activate', (event) => void precache.activate(event))

/** Garde les fichiers qui manquent encore. Workbox ne le fait que pour un évènement « install ». */
let filling: Promise<unknown> | null = null
function fillCache(event: ExtendableEvent) {
  filling ??= precache
    .install({
      type: 'install',
      waitUntil: (work: Promise<unknown>) => event.waitUntil(work),
    } as ExtendableEvent)
    .finally(() => (filling = null))
  return filling
}

self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'KEEP_FILES') {
    event.waitUntil(
      fillCache(event).then(
        () => event.ports[0]?.postMessage(true),
        () => event.ports[0]?.postMessage(false),
      ),
    )
  }
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting()
  // À l'ouverture de l'application : un autre onglet a peut-être une saisie en cours
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING_IF_ALONE') {
    event.waitUntil(
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((windows) => (windows.length <= 1 ? self.skipWaiting() : undefined)),
    )
  }
})

interface PhoneAlert {
  title: string
  body: string
  url: string
  tag: string
}

self.addEventListener('push', (event) => {
  const { title, body, url, tag } = event.data!.json() as PhoneAlert
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      data: { url },
      icon: '/icons/icon-192.png',
      lang: 'fr',
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { url } = event.notification.data as { url: string }
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (windows) => {
      const [open] = windows
      if (!open) return self.clients.openWindow(url)
      // L'application change de page elle-même : la recharger perdrait une saisie en cours
      open.postMessage({ type: 'OPEN_PAGE', url })
      return open.focus()
    }),
  )
})

if (isDemo) {
  // La démo simule l'API avec MSW, dans ce même service worker. Les écouteurs ci-dessous passent
  // avant ceux de MSW et lui laissent uniquement les requêtes `/api/`.
  self.addEventListener('install', (event) => {
    event.stopImmediatePropagation()
    // Ancienne démo : son service worker (MSW seul) bloquerait celui-ci, et l'application attend
    // l'activation pour s'afficher. Il ne garde aucun fichier : on le remplace tout de suite.
    const active = self.registration.active
    if (active && active.scriptURL !== self.location.href) event.waitUntil(self.skipWaiting())
  })
  self.addEventListener('fetch', (event) => {
    if (!new URL(event.request.url).pathname.startsWith('/api/')) event.stopImmediatePropagation()
  })
  self.addEventListener('message', (event) => {
    if (event.data === 'MOCK_ACTIVATE') {
      event.waitUntil(
        new Promise((resolve) => setTimeout(resolve, DEMO_CACHE_DELAY_MS)).then(() =>
          fillCache(event),
        ),
      )
    }
    // MSW se désinstalle quand le dernier onglet se ferme : l'application ne s'ouvrirait plus
    // sans réseau
    if (event.data === 'CLIENT_CLOSE') event.stopImmediatePropagation()
  })
  self.importScripts('/mockServiceWorker.js')
}
