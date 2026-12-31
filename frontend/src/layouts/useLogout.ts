import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { readPending, type Pending } from '../features/offline/pending'

/** Déconnexion, avec un avertissement si du travail gardé sur l'appareil serait perdu. */
export function useLogout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  /** Ce qui serait perdu ; `null` : pas de confirmation en cours. */
  const [pending, setPending] = useState<Pending | null>(null)

  const confirm = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  // Lu au moment du clic : une note vient peut-être d'être gardée sur l'appareil
  const request = async () => {
    const found = user ? await readPending(user.id).catch(() => null) : null
    if (found && found.grades + found.records > 0) setPending(found)
    else await confirm()
  }

  return { pending, request, confirm, cancel: () => setPending(null) }
}

export type Logout = ReturnType<typeof useLogout>
