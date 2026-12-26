import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { countPending, listGrids } from '../features/offline/db'

/** Déconnexion, avec un avertissement si des notes gardées sur l'appareil seraient perdues. */
export function useLogout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  /** Notes qui seraient perdues ; `null` : pas de confirmation en cours. */
  const [pendingGrades, setPendingGrades] = useState<number | null>(null)

  const confirm = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  // Lu au moment du clic : une note vient peut-être d'être gardée sur l'appareil
  const request = async () => {
    const grids = user ? await listGrids(user.id).catch(() => []) : []
    const pending = grids.reduce((sum, grid) => sum + countPending(grid), 0)
    if (pending > 0) setPendingGrades(pending)
    else await confirm()
  }

  return { pendingGrades, request, confirm, cancel: () => setPendingGrades(null) }
}

export type Logout = ReturnType<typeof useLogout>
