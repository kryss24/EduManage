import { useEffect, useMemo } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { SpacesResponseDto } from '../../api/types/spaces'
import { useAuth } from '../../auth/AuthContext'
import { ProtectedRoute } from '../../auth/ProtectedRoute'
import { getDefaultHomeRoute } from '../../config/navigation'
import type { OpenedSpace } from '../../types/auth'
import { ChooseSpacePage } from './ChooseSpacePage'
import { CHOOSE_POST_PATH, useOpenSpaceMutation, useSpacesQuery } from './hooks'

function openable({ parent, posts }: SpacesResponseDto): OpenedSpace[] {
  const work = posts.map(({ role, school }) => ({ space: role, school }))
  return parent ? [{ space: 'PARENT', school: null }, ...work] : work
}

/**
 * Une personne qui a plusieurs rôles en ouvre un à la fois : leurs droits ne se mélangent pas.
 * Rien ne change pour les autres comptes.
 */
export function SpaceGate() {
  const { user, hasSpaceChoice, openedSpace, effectiveSchoolId, closeSpace } = useAuth()
  const { pathname } = useLocation()
  const { data } = useSpacesQuery()
  const { mutateAsync: open } = useOpenSpaceMutation()

  // Ce qui est ouvert vient d'être retiré par l'école : ce qui reste, si c'est ainsi, s'ouvre
  const left = useMemo(() => {
    if (!data || !openedSpace) return null
    const all = openable(data)
    const isOpen = (o: OpenedSpace) =>
      o.space === openedSpace && (o.space === 'PARENT' || o.school.id === effectiveSchoolId)
    return all.some(isOpen) ? null : all
  }, [data, openedSpace, effectiveSchoolId])

  useEffect(() => {
    if (!left) return
    closeSpace()
      .then(() => (left.length === 1 ? open(left[0]!) : undefined))
      .catch(() => undefined)
  }, [left, closeSpace, open])

  if (pathname === CHOOSE_POST_PATH) {
    return (
      <ProtectedRoute>
        {hasSpaceChoice ? (
          <ChooseSpacePage />
        ) : (
          user && <Navigate to={getDefaultHomeRoute(user.role)} replace />
        )}
      </ProtectedRoute>
    )
  }
  if (!user || (!hasSpaceChoice && user.role !== 'PARENT' && user.role !== 'TEACHER')) {
    return <Outlet />
  }
  if (hasSpaceChoice && !openedSpace) return <ChooseSpacePage />

  // Page de l'autre espace : adresse gardée en favori, ou accès retiré depuis
  const isParentPage = pathname === '/parent' || pathname.startsWith('/parent/')
  if (isParentPage !== (user.role === 'PARENT')) {
    return <Navigate to={getDefaultHomeRoute(user.role)} replace />
  }
  return <Outlet />
}
