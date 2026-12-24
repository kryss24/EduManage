import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'

export const worker = setupWorker(...handlers)

/** La démo n'a qu'un service worker : celui de l'application, qui inclut celui de MSW. */
export const workerUrl = import.meta.env.MODE === 'demo' ? '/sw.js' : '/mockServiceWorker.js'
