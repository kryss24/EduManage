import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, configureApiClient } from '../api/client'
import * as authApi from '../api/resources/auth'
import {
  loadLastSchool,
  loadOfflineSession,
  purgeOfflineData,
} from '../features/offline/db'
import type { AuthSession, UserRole } from '../types/auth'
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext'
import { useSelectedSchool } from './useSelectedSchool'

/** Un autre compte s'est connecté sur cet appareil : l'accès hors connexion du précédent s'arrête. */
async function forgetOtherOfflineSession(userId: string) {
  const previous = await loadOfflineSession().catch(() => null)
  if (previous && previous.user.id !== userId) {
    await purgeOfflineData(previous.user.id, { keepPending: true }).catch(() => undefined)
  }
}

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const accessTokenRef = useRef<string | null>(null)
  const userIdRef = useRef<string | null>(null)

  const [status, setStatus] = useState<AuthStatus>('loading')
  const [session, setSession] = useState<AuthSession | null>(null)
  const accountSchool = session?.school ?? null
  const { selectedSchool, selectedSchoolRef, setSelectedSchool, resetSelectedSchool } =
    useSelectedSchool(accountSchool)
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null)
  const [reauthRequired, setReauthRequired] = useState(false)

  const clearAuthState = useCallback(
    (expiredMessage: string | null = null) => {
      accessTokenRef.current = null
      userIdRef.current = null
      setReauthRequired(false)
      resetSelectedSchool(null)
      setSession(null)
      setStatus('unauthenticated')
      setSessionExpiredMessage(expiredMessage)
      queryClient.clear()
    },
    [queryClient, resetSelectedSchool],
  )

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    try {
      const response = await authApi.refresh()
      accessTokenRef.current = response.access
      return response.access
    } catch (error) {
      // Seul un refus du serveur met fin à la session : une coupure réseau n'y touche pas
      const refused = error instanceof ApiError && error.status >= 400 && error.status < 500
      if (!refused || error.status === 429) throw error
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
        if (userIdRef.current) {
          setReauthRequired(true)
        } else {
          clearAuthState('Session expirée')
        }
      },
    })
    return () => {
      configureApiClient(null)
    }
  }, [clearAuthState, refreshAccessToken, selectedSchoolRef])

  useEffect(() => {
    let active = true

    async function bootstrapSession() {
      try {
        const token = await refreshAccessToken()
        if (!active) return
        if (!token) {
          setStatus('unauthenticated')
          return
        }
        const me = await authApi.getMe(token)
        // Page rechargée : l'enseignant reste dans l'école qu'il avait ouverte
        const lastSchool =
          me.user.role === 'TEACHER' ? await loadLastSchool(me.user.id).catch(() => null) : null
        if (!active) return
        resetSelectedSchool(lastSchool)
        userIdRef.current = me.user.id
        setSession({
          user: me.user,
          school: me.school,
          permissions: me.permissions,
        })
        setStatus('authenticated')
      } catch (error) {
        if (!active) return
        const unreachable = !(error instanceof ApiError) || error.status >= 500
        // Sans réseau, l'enseignant qui a préparé une grille retrouve son espace ; toute requête
        // au serveur exigera de toute façon une session valide
        const offline = unreachable ? await loadOfflineSession().catch(() => null) : null
        if (!active) return
        if (offline) {
          userIdRef.current = offline.user.id
          if (offline.user.role === 'TEACHER') {
            resetSelectedSchool(offline.school)
          }
          setSession(offline)
          setStatus('authenticated')
          return
        }
        clearAuthState(
          unreachable
            ? 'Serveur injoignable. Vérifiez votre connexion, puis rechargez la page.'
            : null,
        )
      }
    }

    void bootstrapSession()
    return () => {
      active = false
    }
  }, [clearAuthState, refreshAccessToken, resetSelectedSchool])

  const login = useCallback(
    async (email: string, password: string): Promise<UserRole> => {
      const response = await authApi.login({ email, password })
      accessTokenRef.current = response.access
      setSessionExpiredMessage(null)
      setReauthRequired(false)
      if (userIdRef.current === response.user.id) {
        // Même personne après une expiration : la page ouverte et l'école choisie sont gardées
        void queryClient.invalidateQueries()
      } else {
        resetSelectedSchool(null)
        queryClient.clear()
        await forgetOtherOfflineSession(response.user.id)
      }
      userIdRef.current = response.user.id
      setSession({
        user: response.user,
        school: response.school,
        permissions: response.permissions,
      })
      setStatus('authenticated')
      return response.user.role
    },
    [queryClient, resetSelectedSchool],
  )

  const logout = useCallback(async () => {
    const token = accessTokenRef.current
    const userId = userIdRef.current
    try {
      if (token) {
        await authApi.logout(token)
      }
    } catch {
      // Déconnexion locale assurée même si le serveur est injoignable
    } finally {
      if (userId) await purgeOfflineData(userId).catch(() => undefined)
      clearAuthState(null)
    }
  }, [clearAuthState])

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      await authApi.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
      })
      // Les notes pas encore envoyées attendent la reconnexion de la même personne
      if (userIdRef.current) {
        await purgeOfflineData(userIdRef.current, { keepPending: true }).catch(() => undefined)
      }
      clearAuthState(null)
    },
    [clearAuthState],
  )

  const clearSessionExpiredMessage = useCallback(() => {
    setSessionExpiredMessage(null)
  }, [])

  const effectiveSchool =
    session?.user.role === 'SUPER_ADMIN' ? selectedSchool : (selectedSchool ?? accountSchool)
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
      reauthRequired,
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
      reauthRequired,
      clearSessionExpiredMessage,
      setSelectedSchool,
      login,
      logout,
      changePassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
