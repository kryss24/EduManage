import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { AuthSession, UserRole } from '../types/auth'
import { AuthContext, type AuthContextValue } from './AuthContext'
import { DEMO_SESSIONS } from './permissions'

interface MockAuthProviderProps {
  children: ReactNode
  initialRole?: UserRole | null
}

/**
 * Fournisseur d'authentification démo temporaire (SCRUM-6).
 * Stocke la session uniquement en mémoire React ; sera remplacé par le AuthProvider réel en F1.
 */
export function MockAuthProvider({ children, initialRole = null }: MockAuthProviderProps) {
  const [session, setSession] = useState<AuthSession | null>(() =>
    initialRole ? DEMO_SESSIONS[initialRole] : null,
  )

  const isMockMode = import.meta.env.VITE_USE_MOCK_AUTH !== 'false'

  const loginAsRole = useCallback((role: UserRole) => {
    setSession(DEMO_SESSIONS[role])
  }, [])

  const loginWithEmail = useCallback(
    async (email: string, _password: string): Promise<UserRole> => {
      void _password
      const normalized = email.trim().toLowerCase()
      const matched = Object.values(DEMO_SESSIONS).find(
        (entry) => entry.user.email.toLowerCase() === normalized,
      )
      const selected = matched ?? DEMO_SESSIONS.SCHOOL_ADMIN
      setSession(selected)
      return selected.user.role
    },
    [],
  )

  const logout = useCallback(() => {
    setSession(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated: session !== null,
      isMockMode,
      user: session?.user ?? null,
      school: session?.school ?? null,
      permissions: session?.permissions ?? null,
      loginWithEmail,
      loginAsRole,
      logout,
    }),
    [session, isMockMode, loginWithEmail, loginAsRole, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
