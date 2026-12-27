import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { getDefaultHomeRoute } from '../../config/navigation'
import { ChooseSpacePage } from './ChooseSpacePage'
import { useSpacesQuery } from './hooks'

/**
 * Un parent qui enseigne ouvre un espace à la fois : leurs droits ne se mélangent pas.
 * Rien ne change pour les autres comptes.
 */
export function SpaceGate() {
  const { user, spaces, pendingSpaces, openedSpace, openSpace } = useAuth()
  const { pathname } = useLocation()
  const { data } = useSpacesQuery()

  // L'espace ouvert vient d'être retiré par sa dernière école : l'autre prend le relais
  const isOpen = { PARENT: Boolean(data?.parent), TEACHER: Boolean(data?.teacher) }
  const other = openedSpace === 'PARENT' ? 'TEACHER' : 'PARENT'
  const wasRemoved = openedSpace !== null && data !== undefined && !isOpen[openedSpace]
  const fallback = wasRemoved && isOpen[other] ? other : null

  useEffect(() => {
    if (fallback) void openSpace(fallback).catch(() => undefined)
  }, [fallback, openSpace])

  if (user?.role !== 'PARENT' && user?.role !== 'TEACHER') return <Outlet />
  if (spaces.length + pendingSpaces.length > 1 && !openedSpace) return <ChooseSpacePage />

  // Page de l'autre espace : adresse gardée en favori, ou accès retiré depuis
  const isParentPage = pathname === '/parent' || pathname.startsWith('/parent/')
  if (isParentPage !== (user.role === 'PARENT')) {
    return <Navigate to={getDefaultHomeRoute(user.role)} replace />
  }
  return <Outlet />
}
