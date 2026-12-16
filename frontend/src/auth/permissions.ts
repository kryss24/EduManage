import type { AccessLevel, FeatureKey, PermissionsMap, UserRole } from '../types/auth'

const ACCESS_RANK: Record<AccessLevel, number> = {
  '-': 0,
  L: 1,
  E: 2,
  A: 3,
}

export function hasFeatureAccess(
  permissions: PermissionsMap | null | undefined,
  feature: FeatureKey,
  minLevel: Exclude<AccessLevel, '-'> = 'L',
): boolean {
  if (!permissions) return false
  const current = permissions[feature] ?? '-'
  return ACCESS_RANK[current] >= ACCESS_RANK[minLevel]
}

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super administrateur',
  SCHOOL_ADMIN: "Administrateur d'école",
  TEACHER: 'Enseignant',
  PARENT: 'Parent',
  CASHIER: 'Caissier',
}
