import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { RouteErrorBoundary } from './RouteErrorBoundary'

/** Contenu d'une page : son chargement et ses erreurs laissent le menu en place. */
export function PageOutlet() {
  const { pathname } = useLocation()
  return (
    <RouteErrorBoundary resetKey={pathname}>
      <Suspense
        fallback={
          <p role="status" className="p-6 text-sm text-[var(--color-text-muted)]">
            Chargement de la page...
          </p>
        }
      >
        <Outlet />
      </Suspense>
    </RouteErrorBoundary>
  )
}
