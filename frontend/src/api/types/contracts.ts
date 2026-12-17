import type { AuthSchool } from '../../types/auth'
import type { SchoolPlan } from './schoolsUsers'

/**
 * Représentation minimale d'une école pour le sélecteur SUPER_ADMIN.
 */
export interface SchoolOption extends AuthSchool {
  city?: string
  plan?: SchoolPlan
  is_active?: boolean
}
