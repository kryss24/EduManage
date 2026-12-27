import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState, type RefObject } from 'react'
import { saveLastSpace } from '../features/offline/db'
import type { AuthSchool, AuthSession, OpenedSpace, SpaceRole } from '../types/auth'
import { loadSession } from './session'

interface SpaceOptions {
  userIdRef: RefObject<string | null>
  selectedSchoolRef: RefObject<AuthSchool | null>
  resetSelectedSchool: (school: AuthSchool | null) => void
  setSession: (session: AuthSession) => void
}

/** Espace parent ou poste ouvert. La référence sert aux requêtes, l'état à l'affichage. */
export function useOpenedSpace({
  userIdRef,
  selectedSchoolRef,
  resetSelectedSchool,
  setSession,
}: SpaceOptions) {
  const queryClient = useQueryClient()
  const spaceRef = useRef<SpaceRole | null>(null)
  const [openedSpace, setState] = useState<SpaceRole | null>(null)

  /** Début ou fin de session, ou espace relu. */
  const resetSpace = useCallback((space: SpaceRole | null) => {
    spaceRef.current = space
    setState(space)
  }, [])

  /** Ce qui est ouvert, à relire tel quel. */
  const currentSpace = useCallback((): OpenedSpace | null => {
    const space = spaceRef.current
    if (space === 'PARENT') return { space, school: null }
    const school = selectedSchoolRef.current
    return space && school ? { space, school } : null
  }, [selectedSchoolRef])

  const openSpace = useCallback(
    async (wanted: OpenedSpace) => {
      const owner = userIdRef.current
      // Même rôle dans une autre école : mêmes droits, rien à relire, même sans réseau
      if (spaceRef.current !== wanted.space) {
        const { session, opened } = await loadSession(wanted)
        if (userIdRef.current !== session.user.id) return
        resetSpace(opened?.space ?? null)
        resetSelectedSchool(opened?.school ?? null)
        setSession(session)
        if (!opened) return queryClient.clear()
      } else {
        resetSelectedSchool(wanted.school)
      }
      // Rien de l'autre poste ne reste à l'écran ni en mémoire
      queryClient.clear()
      if (owner) void saveLastSpace(owner, wanted).catch(() => undefined)
    },
    [queryClient, resetSelectedSchool, resetSpace, setSession, userIdRef],
  )

  /** Ce qui était ouvert vient d'être retiré : la personne choisit de nouveau. */
  const closeSpace = useCallback(async () => {
    resetSpace(null)
    resetSelectedSchool(null)
    const { session } = await loadSession(null)
    if (userIdRef.current !== session.user.id) return
    setSession(session)
    queryClient.clear()
  }, [queryClient, resetSelectedSchool, resetSpace, setSession, userIdRef])

  const refreshSession = useCallback(async () => {
    const { session, opened } = await loadSession(currentSpace())
    if (userIdRef.current !== session.user.id) return
    resetSpace(opened?.space ?? null)
    setSession(session)
  }, [currentSpace, resetSpace, setSession, userIdRef])

  return { openedSpace, spaceRef, currentSpace, resetSpace, openSpace, closeSpace, refreshSession }
}
