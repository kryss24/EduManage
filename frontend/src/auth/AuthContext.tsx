import { createContext, useContext } from 'react'
import type { AuthSchool, AuthUser, PermissionsMap, UserRole } from '../types/auth'

export interface AuthContextValue {
  isAuthenticated: boolean
  isMockMode: boolean
  user: AuthUser | null
  school: AuthSchool | null
  permissions: PermissionsMap | null
  loginWithEmail: (email: string, password: string) => Promise<UserRole>
  loginAsRole: (role: UserRole) => void
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth doit être utilisé à l’intérieur d’un AuthProvider.')
  }
  return ctx
}
