import { Suspense, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { PageReady } from './PageReady'
import { RouteErrorBoundary } from './RouteErrorBoundary'

function RouteLoadingFallback() {
  return (
    <div className="p-6 text-sm text-[var(--color-text-muted)]" role="status">
      Chargement de la page...
    </div>
  )
}

/** Entoure chaque page : attente de son code, erreur éventuelle, titre de l'onglet. */
export function PageFrame({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <RouteErrorBoundary resetKey={pathname}>
      <Suspense fallback={<RouteLoadingFallback />}>
        {children}
        <PageReady />
      </Suspense>
    </RouteErrorBoundary>
  )
}
