import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import type { AuthSchool } from '../types/auth'

/** École choisie par la personne ; `accountSchool` vaut tant qu'elle n'a rien choisi. */
export function useSelectedSchool(accountSchool: AuthSchool | null) {
  const queryClient = useQueryClient()
  const selectedSchoolRef = useRef<AuthSchool | null>(null)
  const [selectedSchool, setState] = useState<AuthSchool | null>(null)

  /** Pose l'école sans toucher au cache : début ou fin de session. */
  const resetSelectedSchool = useCallback((school: AuthSchool | null) => {
    selectedSchoolRef.current = school
    setState(school)
  }, [])

  const setSelectedSchool = useCallback(
    (next: AuthSchool | null) => {
      const previous = selectedSchoolRef.current ?? accountSchool
      resetSelectedSchool(next)
      // Même école : vider le cache interromprait les lectures en cours
      if ((next ?? accountSchool)?.id !== previous?.id) queryClient.clear()
    },
    [queryClient, accountSchool, resetSelectedSchool],
  )

  return { selectedSchool, selectedSchoolRef, setSelectedSchool, resetSelectedSchool }
}
