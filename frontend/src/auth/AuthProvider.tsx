import { useQueryClient } from '@tanstack/react-query'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { configureApiClient } from '../api/client'
import * as authApi from '../api/resources/auth'
import type { AuthSchool, AuthSession, UserRole } from '../types/auth'
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const accessTokenRef = useRef<string | null>(null)
  const selectedSchoolRef = useRef<AuthSchool | null>(null)

  const [status, setStatus] = useState<AuthStatus>('loading')
  const [session, setSession] = useState<AuthSession | null>(null)
  const [selectedSchool, setSelectedSchoolState] = useState<AuthSchool | null>(null)
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null)

  const clearAuthState = useCallback(
    (expiredMessage: string | null = null) => {
      accessTokenRef.current = null
      selectedSchoolRef.current = null
      setSelectedSchoolState(null)
      setSession(null)
      setStatus('unauthenticated')
      setSessionExpiredMessage(expiredMessage)
      queryClient.clear()
    },
    [queryClient],
  )

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    try {
      const response = await authApi.refresh()
      accessTokenRef.current = response.access
      return response.access
    } catch {
      accessTokenRef.current = null
      return null
    }
  }, [])

  useEffect(() => {
    configureApiClient({
      getAccessToken: () => accessTokenRef.current,
      getSchoolId: () => selectedSchoolRef.current?.id ?? null,
      refreshAccessToken,
      onSessionExpired: () => {
        clearAuthState('Session expirée')
      },
    })
    return () => {
      configureApiClient(null)
    }
  }, [clearAuthState, refreshAccessToken])

  useEffect(() => {
    let active = true

    async function bootstrapSession() {
      const token = await refreshAccessToken()
      if (!active) return
      if (!token) {
        setStatus('unauthenticated')
        return
      }
      try {
        const me = await authApi.getMe(token)
        if (!active) return
        setSession({
          user: me.user,
          school: me.school,
          permissions: me.permissions,
        })
        setStatus('authenticated')
      } catch {
        if (!active) return
        clearAuthState(null)
      }
    }

    void bootstrapSession()
    return () => {
      active = false
    }
  }, [clearAuthState, refreshAccessToken])

  const login = useCallback(
    async (email: string, password: string): Promise<UserRole> => {
      const response = await authApi.login({ email, password })
      accessTokenRef.current = response.access
      selectedSchoolRef.current = null
      setSelectedSchoolState(null)
      setSessionExpiredMessage(null)
      queryClient.clear()
      setSession({
        user: response.user,
        school: response.school,
        permissions: response.permissions,
      })
      setStatus('authenticated')
      return response.user.role
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    const token = accessTokenRef.current
    try {
      if (token) {
        await authApi.logout(token)
      }
    } catch {
      // Déconnexion locale assurée même si le serveur est injoignable
    } finally {
      clearAuthState(null)
    }
  }, [clearAuthState])

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      await authApi.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
      })
      clearAuthState(null)
    },
    [clearAuthState],
  )

  const setSelectedSchool = useCallback(
    (nextSchool: AuthSchool | null) => {
      selectedSchoolRef.current = nextSchool
      setSelectedSchoolState(nextSchool)
      queryClient.clear()
    },
    [queryClient],
  )

  const clearSessionExpiredMessage = useCallback(() => {
    setSessionExpiredMessage(null)
  }, [])

  const effectiveSchool =
    session?.user.role === 'SUPER_ADMIN' ? selectedSchool : (session?.school ?? null)
  const effectiveSchoolId = effectiveSchool?.id ?? null

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      isAuthenticated: status === 'authenticated' && session !== null,
      user: session?.user ?? null,
      school: effectiveSchool,
      selectedSchoolId: selectedSchool?.id ?? null,
      effectiveSchoolId,
      permissions: session?.permissions ?? null,
      sessionExpiredMessage,
      clearSessionExpiredMessage,
      setSelectedSchool,
      login,
      logout,
      changePassword,
    }),
    [
      status,
      session,
      effectiveSchool,
      selectedSchool?.id,
      effectiveSchoolId,
      sessionExpiredMessage,
      clearSessionExpiredMessage,
      setSelectedSchool,
      login,
      logout,
      changePassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
