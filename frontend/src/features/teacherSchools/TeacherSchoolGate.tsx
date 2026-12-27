import { useEffect, type ReactNode } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { ChooseSchoolPage } from './ChooseSchoolPage'
import { useTeacherSchoolsQuery } from './hooks'

/**
 * Un enseignant travaille dans une école à la fois : tant qu'elle n'est pas choisie, aucune
 * page n'est affichée. Avec une seule école et aucune demande, elle s'ouvre toute seule.
 */
export function TeacherSchoolGate({ children }: { children: ReactNode }) {
  const { user, openedSpace, selectedSchoolId, setSelectedSchool } = useAuth()
  const { data, isPending, isPlaceholderData } = useTeacherSchoolsQuery()
  // Qui a plusieurs rôles a déjà choisi son poste, école comprise : voir SpaceGate
  const isTeacher = user?.role === 'TEACHER' && !openedSpace
  const schools = isPlaceholderData ? undefined : data?.results
  const hasUnseenRequest = (data?.requests.length ?? 0) > 0
  const onlySchool = schools?.length === 1 && !hasUnseenRequest ? schools[0] : undefined
  const wasRemoved =
    selectedSchoolId !== null &&
    schools !== undefined &&
    !schools.some((s) => s.id === selectedSchoolId)

  useEffect(() => {
    if (!isTeacher) return
    if (wasRemoved) setSelectedSchool(null)
    else if (!selectedSchoolId && onlySchool) setSelectedSchool(onlySchool)
  }, [isTeacher, wasRemoved, selectedSchoolId, onlySchool, setSelectedSchool])

  if (!isTeacher || (selectedSchoolId && !wasRemoved)) return children
  if (isPending || onlySchool || wasRemoved) {
    return (
      <p className="p-6 text-sm text-[var(--color-text-muted)]" role="status">
        Chargement de vos écoles...
      </p>
    )
  }
  return <ChooseSchoolPage />
}
