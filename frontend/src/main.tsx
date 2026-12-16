import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { resolveApiMode } from './config/env'
import './index.css'

async function enableMockingIfNeeded(): Promise<void> {
  const mode = resolveApiMode()
  if (import.meta.env.DEV && mode === 'mock') {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledFrame: 'bypass' })
  }
}

void enableMockingIfNeeded().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
