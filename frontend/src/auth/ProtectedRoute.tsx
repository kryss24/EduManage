import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import type { AccessLevel, FeatureKey, UserRole } from '../types/auth'
import { useAuth } from './AuthContext'
import { hasFeatureAccess } from './permissions'

interface ProtectedRouteProps {
  children?: ReactNode
  allowedRoles?: UserRole[]
  feature?: FeatureKey
  minLevel?: Exclude<AccessLevel, '-'>
}

export function ProtectedRoute({
  children,
  allowedRoles,
  feature,
  minLevel = 'L',
}: ProtectedRouteProps) {
  const { status, isAuthenticated, user, permissions } = useAuth()

  if (status === 'loading') {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]"
        role="status"
        aria-live="polite"
      >
        <p className="text-sm text-[var(--color-text-muted)]">Restauration de la session...</p>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />
  }

  const roleAllowed = !allowedRoles || allowedRoles.includes(user.role)
  const featureAllowed = !feature || hasFeatureAccess(permissions, feature, minLevel)

  if (!roleAllowed || !featureAllowed) {
    return (
      <div className="p-6 max-w-lg mx-auto my-8 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl text-center">
        <h1 className="text-lg font-semibold text-[var(--color-text)] mb-2">
          Accès non autorisé
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Votre profil ne dispose pas des droits nécessaires pour consulter cette page.
        </p>
      </div>
    )
  }

  return children ? <>{children}</> : <Outlet />
}
