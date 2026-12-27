import { createContext, useContext } from 'react'
import type {
  AuthSchool,
  AuthUser,
  OpenedSpace,
  PermissionsMap,
  Post,
  SpaceRole,
  UserRole,
} from '../types/auth'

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
  posts: Post[]
  /** Plusieurs rôles ou postes, ouverts ou proposés : la personne choisit. */
  hasSpaceChoice: boolean
  /** `null` tant que la personne n'a pas choisi, ou si elle n'a rien à choisir. */
  openedSpace: SpaceRole | null
  openSpace: (wanted: OpenedSpace) => Promise<void>
  /** Revient au choix, quand le poste ouvert vient d'être retiré. */
  closeSpace: () => Promise<void>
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
