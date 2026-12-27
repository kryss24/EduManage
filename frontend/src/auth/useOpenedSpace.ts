import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState, type RefObject } from 'react'
import { saveLastSpace } from '../features/offline/db'
import type { AuthSchool, AuthSession, SpaceRole } from '../types/auth'
import { loadSession } from './session'

interface SpaceOptions {
  userIdRef: RefObject<string | null>
  selectedSchoolRef: RefObject<AuthSchool | null>
  resetSelectedSchool: (school: AuthSchool | null) => void
  setSession: (session: AuthSession) => void
}

/** Espace ouvert. La référence sert aux requêtes, l'état à l'affichage. */
export function useOpenedSpace({
  userIdRef,
  selectedSchoolRef,
  resetSelectedSchool,
  setSession,
}: SpaceOptions) {
  const queryClient = useQueryClient()
  const spaceRef = useRef<SpaceRole | null>(null)
  const [openedSpace, setState] = useState<SpaceRole | null>(null)
  /** École ouverte en quittant l'espace enseignant : on la retrouve en y revenant. */
  const teacherSchoolRef = useRef<AuthSchool | null>(null)

  const applySpace = useCallback((space: SpaceRole | null) => {
    spaceRef.current = space
    setState(space)
  }, [])

  /** Début ou fin de session. */
  const resetSpace = useCallback(
    (space: SpaceRole | null) => {
      teacherSchoolRef.current = null
      applySpace(space)
    },
    [applySpace],
  )

  const openSpace = useCallback(
    async (wanted: SpaceRole) => {
      const { session, space } = await loadSession(wanted)
      if (userIdRef.current !== session.user.id) return
      if (spaceRef.current === 'TEACHER') teacherSchoolRef.current = selectedSchoolRef.current
      applySpace(space)
      resetSelectedSchool(space === 'TEACHER' ? teacherSchoolRef.current : null)
      setSession(session)
      // Rien de l'autre espace ne reste à l'écran ni en mémoire
      queryClient.clear()
      if (space) void saveLastSpace(session.user.id, space).catch(() => undefined)
    },
    [applySpace, queryClient, resetSelectedSchool, selectedSchoolRef, setSession, userIdRef],
  )

  const refreshSession = useCallback(async () => {
    const { session, space } = await loadSession(spaceRef.current)
    if (userIdRef.current !== session.user.id) return
    applySpace(space)
    setSession(session)
  }, [applySpace, setSession, userIdRef])

  return { openedSpace, spaceRef, resetSpace, applySpace, openSpace, refreshSession }
}
