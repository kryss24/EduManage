import { useAuth } from '../../auth'
import { GUIDES_BY_ROLE } from './guides'

/** Guides du rôle ouvert, et l'adresse de sa page d'aide. */
export function useGuides() {
  const { user } = useAuth()
  const isParent = user?.role === 'PARENT'
  return {
    isParent,
    chapters: user ? GUIDES_BY_ROLE[user.role] : [],
    base: isParent ? '/parent/help' : '/help',
  }
}
