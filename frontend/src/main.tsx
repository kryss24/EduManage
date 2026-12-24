import { StrictMode } from 'react'
import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource-variable/playwrite-fr-moderne'
import { createRoot } from 'react-dom/client'
import App from './App'
import { resolveApiMode } from './config/env'
import './index.css'
import './pwa/installPrompt'

async function enableMockingIfNeeded(): Promise<void> {
  if ((import.meta.env.DEV || import.meta.env.MODE === 'demo') && resolveApiMode() === 'mock') {
    const { worker, workerUrl } = await import('./mocks/browser')
    await worker.start({
      onUnhandledFrame: 'bypass',
      serviceWorker: { url: workerUrl },
    })
  }
}

void enableMockingIfNeeded().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
