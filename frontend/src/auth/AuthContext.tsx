import { createContext, useContext } from 'react'
import type { AuthSchool, AuthUser, PermissionsMap, SpaceRole, UserRole } from '../types/auth'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export interface AuthContextValue {
  status: AuthStatus
  isAuthenticated: boolean
  user: AuthUser | null
  school: AuthSchool | null
  selectedSchoolId: string | null
  effectiveSchoolId: string | null
  permissions: PermissionsMap | null
  spaces: SpaceRole[]
  /** Espaces qu'une demande d'école en attente ouvrirait. */
  pendingSpaces: SpaceRole[]
  /** `null` tant que la personne n'a pas choisi, ou si elle n'a qu'un espace. */
  openedSpace: SpaceRole | null
  openSpace: (space: SpaceRole) => Promise<void>
  /** Relit les espaces du compte, après une réponse à une école. */
  refreshSession: () => Promise<void>
  sessionExpiredMessage: string | null
  /** Session expirée pendant l'utilisation : mot de passe redemandé sans quitter la page. */
  reauthRequired: boolean
  clearSessionExpiredMessage: () => void
  setSelectedSchool: (school: AuthSchool | null) => void
  login: (email: string, password: string) => Promise<UserRole>
  logout: () => Promise<void>
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth doit être utilisé à l’intérieur d’un AuthProvider.')
  }
  return ctx
}
