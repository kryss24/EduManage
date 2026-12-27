import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: { url: string; revision: string | null }[]
}

/*
 * Seuls les fichiers de l'application sont mis en cache. Aucune route ne concerne `/api/` :
 * ses réponses contiennent des données d'élèves mineurs et ne doivent jamais être conservées ici.
 */
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }),
)

self.addEventListener('message', (event) => {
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

if (import.meta.env.MODE === 'demo') {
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
    // MSW se désinstalle quand le dernier onglet se ferme : l'application ne s'ouvrirait plus
    // sans réseau
    if (event.data === 'CLIENT_CLOSE') event.stopImmediatePropagation()
  })
  self.importScripts('/mockServiceWorker.js')
}
