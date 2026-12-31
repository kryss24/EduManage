import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, configureApiClient } from '../api/client'
import * as authApi from '../api/resources/auth'
import { loadOfflineSession, purgeOfflineData } from '../features/offline/db'
import { stopPhoneAlerts } from '../pwa/phoneAlerts'
import type { AuthSession, UserRole } from '../types/auth'
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext'
import { hasSpaceChoice, loadSession, restoreSession, toSession } from './session'
import { useChangePassword } from './useChangePassword'
import { useOpenedSpace } from './useOpenedSpace'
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
  const { openedSpace, spaceRef, currentSpace, resetSpace, openSpace, closeSpace, refreshSession } =
    useOpenedSpace({ userIdRef, selectedSchoolRef, resetSelectedSchool, setSession })
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null)
  const [reauthRequired, setReauthRequired] = useState(false)

  const clearAuthState = useCallback(
    (expiredMessage: string | null = null) => {
      accessTokenRef.current = null
      userIdRef.current = null
      setReauthRequired(false)
      resetSpace(null)
      resetSelectedSchool(null)
      setSession(null)
      setStatus('unauthenticated')
      setSessionExpiredMessage(expiredMessage)
      queryClient.clear()
    },
    [queryClient, resetSelectedSchool, resetSpace],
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
      getSpace: () => spaceRef.current,
      refreshAccessToken,
      onSessionExpired: () => {
        if (userIdRef.current) setReauthRequired(true)
        else clearAuthState('Session expirée')
      },
    })
    return () => {
      configureApiClient(null)
    }
  }, [clearAuthState, refreshAccessToken, selectedSchoolRef, spaceRef])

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
        const restored = await restoreSession(token)
        if (!active) return
        resetSelectedSchool(restored.school)
        resetSpace(restored.opened?.space ?? null)
        userIdRef.current = restored.session.user.id
        setSession(restored.session)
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
            if (hasSpaceChoice(offline)) resetSpace('TEACHER')
          }
          setSession(offline)
          setStatus('authenticated')
          return
        }
        clearAuthState(
          unreachable
            ? 'Serveur injoignable. Vérifiez votre connexion, puis rechargez la page.'
            : error.status === 429
              ? 'Trop de demandes en même temps. Rechargez la page dans une minute.'
              : null,
        )
      }
    }

    void bootstrapSession()
    return () => {
      active = false
    }
  }, [clearAuthState, refreshAccessToken, resetSelectedSchool, resetSpace])

  const login = useCallback(
    async (email: string, password: string): Promise<UserRole> => {
      const response = await authApi.login({ email, password })
      accessTokenRef.current = response.access
      setSessionExpiredMessage(null)
      setReauthRequired(false)
      let next = toSession(response)
      if (userIdRef.current === response.user.id) {
        // Même personne après une expiration : page et poste choisis sont gardés
        const wanted = currentSpace()
        if (wanted) {
          const reopened = await loadSession(wanted, response.access)
          resetSpace(reopened.opened?.space ?? null)
          next = reopened.session
        }
        void queryClient.invalidateQueries()
      } else {
        resetSpace(null)
        resetSelectedSchool(null)
        queryClient.clear()
        await forgetOtherOfflineSession(response.user.id)
      }
      userIdRef.current = response.user.id
      setSession(next)
      setStatus('authenticated')
      return next.user.role
    },
    [currentSpace, queryClient, resetSelectedSchool, resetSpace],
  )

  const logout = useCallback(async () => {
    const token = accessTokenRef.current
    const userId = userIdRef.current
    // Le prochain à se connecter ici ne doit pas recevoir les messages de cette famille
    await stopPhoneAlerts().catch(() => undefined)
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

  const changePassword = useChangePassword(userIdRef, clearAuthState)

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
      spaces: session?.spaces ?? [],
      posts: session?.posts ?? [],
      hasSpaceChoice: hasSpaceChoice(session),
      openedSpace,
      openSpace,
      closeSpace,
      refreshSession,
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
      openedSpace,
      openSpace,
      closeSpace,
      refreshSession,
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
