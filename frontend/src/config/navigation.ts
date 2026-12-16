import { hasFeatureAccess } from '../auth/permissions'
import type { AccessLevel, FeatureKey, PermissionsMap, UserRole } from '../types/auth'

export type NavIconName =
  | 'dashboard'
  | 'schools'
  | 'classrooms'
  | 'students'
  | 'teachers'
  | 'subjects'
  | 'grades'
  | 'finance'
  | 'settings'
  | 'home'
  | 'results'
  | 'support'
  | 'notifications'
  | 'profile'

export interface NavItem {
  id: string
  to: string
  label: string
  icon: NavIconName
  feature?: FeatureKey
  minLevel?: Exclude<AccessLevel, '-'>
  roles?: UserRole[]
}

export const APP_NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    to: '/dashboard',
    label: 'Tableau de bord',
    icon: 'dashboard',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'],
  },
  {
    id: 'schools',
    to: '/schools',
    label: 'Écoles',
    icon: 'schools',
    feature: 'tenants',
    minLevel: 'L',
    roles: ['SUPER_ADMIN'],
  },
  {
    id: 'classrooms',
    to: '/classrooms',
    label: 'Classes',
    icon: 'classrooms',
    feature: 'classrooms',
    minLevel: 'L',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
  },
  {
    id: 'my-classes',
    to: '/my-classes',
    label: 'Mes classes',
    icon: 'classrooms',
    feature: 'classrooms',
    minLevel: 'L',
    roles: ['TEACHER'],
  },
  {
    id: 'students',
    to: '/students',
    label: 'Élèves',
    icon: 'students',
    feature: 'students',
    minLevel: 'L',
  },
  {
    id: 'teachers',
    to: '/teachers',
    label: 'Enseignants',
    icon: 'teachers',
    feature: 'teachers',
    minLevel: 'L',
  },
  {
    id: 'subjects',
    to: '/subjects',
    label: 'Matières',
    icon: 'subjects',
    feature: 'classrooms',
    minLevel: 'A',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
  },
  {
    id: 'grades',
    to: '/grades',
    label: 'Notes',
    icon: 'grades',
    feature: 'grades',
    minLevel: 'L',
  },
  {
    id: 'finance',
    to: '/finance',
    label: 'Finance',
    icon: 'finance',
    feature: 'tuition_payments',
    minLevel: 'E',
  },
  {
    id: 'settings',
    to: '/settings',
    label: 'Paramètres',
    icon: 'settings',
    feature: 'school_settings',
    minLevel: 'L',
  },
]

export const PARENT_TABS: NavItem[] = [
  { id: 'parent-home', to: '/parent', label: 'Accueil', icon: 'home' },
  { id: 'parent-results', to: '/parent/results', label: 'Résultats', icon: 'results' },
  { id: 'parent-support', to: '/parent/support', label: 'Assistance', icon: 'support' },
  {
    id: 'parent-notifications',
    to: '/parent/notifications',
    label: 'Notifications',
    icon: 'notifications',
  },
  { id: 'parent-profile', to: '/parent/profile', label: 'Profil', icon: 'profile' },
]

export function getVisibleNavItems(
  role: UserRole | null | undefined,
  permissions: PermissionsMap | null | undefined,
): NavItem[] {
  if (!role || !permissions) return []
  return APP_NAV_ITEMS.filter((item) => {
    if (item.roles && !item.roles.includes(role)) {
      return false
    }
    if (item.feature && !hasFeatureAccess(permissions, item.feature, item.minLevel ?? 'L')) {
      return false
    }
    return true
  })
}

export function getDefaultHomeRoute(role: UserRole): string {
  switch (role) {
    case 'PARENT':
      return '/parent'
    case 'CASHIER':
      return '/finance'
    case 'TEACHER':
      return '/my-classes'
    default:
      return '/classrooms'
  }
}
