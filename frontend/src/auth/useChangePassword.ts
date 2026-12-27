import { useCallback, type RefObject } from 'react'
import * as authApi from '../api/resources/auth'
import { purgeOfflineData } from '../features/offline/db'

/** Changer de mot de passe ferme la session : la personne se reconnecte avec le nouveau. */
export function useChangePassword(
  userIdRef: RefObject<string | null>,
  clearAuthState: (expiredMessage: string | null) => void,
) {
  return useCallback(
    async (oldPassword: string, newPassword: string) => {
      await authApi.changePassword({ old_password: oldPassword, new_password: newPassword })
      // Les notes pas encore envoyées attendent la reconnexion de la même personne
      if (userIdRef.current) {
        await purgeOfflineData(userIdRef.current, { keepPending: true }).catch(() => undefined)
      }
      clearAuthState(null)
    },
    [clearAuthState, userIdRef],
  )
}
