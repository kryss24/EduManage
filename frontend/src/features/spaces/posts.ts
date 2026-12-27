import type { SpaceRole, UserRole, WorkRole } from '../../types/auth'

/** Nom du poste, tel qu'une école le dit. */
export const POST_LABELS: Record<WorkRole, string> = {
  SCHOOL_ADMIN: 'Direction',
  TEACHER: 'Enseignant',
  CASHIER: 'Caisse',
}

/** Rôles qu'une école peut donner. */
export const SCHOOL_ROLE_LABELS: Record<SpaceRole, string> = { ...POST_LABELS, PARENT: 'Parent' }

/** Couverture et dos du registre : une couleur par métier. */
export const POST_COVERS: Record<WorkRole, { cover: string; spine: string }> = {
  SCHOOL_ADMIN: { cover: '#1f3a5f', spine: '#14263f' },
  TEACHER: { cover: '#214d3a', spine: '#153124' },
  CASHIER: { cover: '#5c232c', spine: '#3f161d' },
}

/** Postes proposés tels quels, sans fiche d'enseignant ni d'élève. */
export function isStaffRole(role: UserRole): role is 'SCHOOL_ADMIN' | 'CASHIER' {
  return role === 'SCHOOL_ADMIN' || role === 'CASHIER'
}
