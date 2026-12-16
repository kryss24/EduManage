import type { AuthSchool } from '../../types/auth'

/**
 * Représentation minimale d'une école pour le sélecteur SUPER_ADMIN (avant F2).
 */
export interface SchoolOption extends AuthSchool {
  city?: string
  is_active?: boolean
}
