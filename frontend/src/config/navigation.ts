import { hasFeatureAccess } from '../auth/permissions'
import type { AccessLevel, FeatureKey, PermissionsMap, UserRole } from '../types/auth'

export type NavIconName =
  | 'dashboard'
  | 'schools'
  | 'classrooms'
  | 'timetable'
  | 'attendance'
  | 'students'
  | 'teachers'
  | 'subjects'
  | 'grades'
  | 'notices'
  | 'finance'
  | 'settings'
  | 'home'
  | 'results'
  | 'support'
  | 'notifications'
  | 'profile'

export type NavSection = 'Pilotage' | 'Scolarité' | 'Administration'

export interface NavItem {
  id: string
  section?: NavSection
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
    section: 'Pilotage',
    to: '/dashboard',
    label: 'Tableau de bord',
    icon: 'dashboard',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER'],
  },
  {
    id: 'schools',
    section: 'Pilotage',
    to: '/schools',
    label: 'Écoles',
    icon: 'schools',
    feature: 'tenants',
    minLevel: 'L',
    roles: ['SUPER_ADMIN'],
  },
  {
    id: 'classrooms',
    section: 'Scolarité',
    to: '/classrooms',
    label: 'Classes',
    icon: 'classrooms',
    feature: 'classrooms',
    minLevel: 'L',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
  },
  {
    id: 'timetable',
    section: 'Scolarité',
    to: '/timetable',
    label: 'Emploi du temps',
    icon: 'timetable',
    feature: 'classrooms',
    minLevel: 'A',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
  },
  {
    id: 'attendance',
    section: 'Scolarité',
    to: '/attendance',
    label: 'Absences',
    icon: 'attendance',
    feature: 'attendance',
    minLevel: 'A',
  },
  {
    id: 'my-classes',
    section: 'Scolarité',
    to: '/my-classes',
    label: 'Mes classes',
    icon: 'classrooms',
    feature: 'classrooms',
    minLevel: 'L',
    roles: ['TEACHER'],
  },
  {
    id: 'my-lessons',
    section: 'Scolarité',
    to: '/my-lessons',
    label: 'Mes cours',
    icon: 'timetable',
    roles: ['TEACHER'],
  },
  {
    id: 'students',
    section: 'Scolarité',
    to: '/students',
    label: 'Élèves',
    icon: 'students',
    feature: 'students',
    minLevel: 'L',
  },
  {
    id: 'teachers',
    section: 'Scolarité',
    to: '/teachers',
    label: 'Enseignants',
    icon: 'teachers',
    feature: 'teachers',
    minLevel: 'L',
  },
  {
    id: 'subjects',
    section: 'Scolarité',
    to: '/subjects',
    label: 'Matières',
    icon: 'subjects',
    feature: 'classrooms',
    minLevel: 'A',
    roles: ['SUPER_ADMIN', 'SCHOOL_ADMIN'],
  },
  {
    id: 'grades',
    section: 'Scolarité',
    to: '/grades',
    label: 'Notes',
    icon: 'grades',
    feature: 'grades',
    minLevel: 'L',
  },
  {
    id: 'notices',
    section: 'Scolarité',
    to: '/notices',
    label: 'Mots aux parents',
    icon: 'notices',
    feature: 'communications',
    minLevel: 'E',
  },
  {
    id: 'support-requests',
    section: 'Scolarité',
    to: '/support-requests',
    label: 'Demandes des parents',
    icon: 'support',
    feature: 'communications',
    minLevel: 'A',
  },
  {
    id: 'my-salaries',
    section: 'Administration',
    to: '/my-salaries',
    label: 'Mes salaires',
    icon: 'finance',
    roles: ['TEACHER'],
  },
  {
    id: 'finance',
    section: 'Administration',
    to: '/finance',
    label: 'Finance',
    icon: 'finance',
    feature: 'tuition_payments',
    minLevel: 'E',
  },
  {
    id: 'settings',
    section: 'Administration',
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
    case 'SCHOOL_ADMIN':
    case 'TEACHER':
      return '/dashboard'
    default:
      return '/classrooms'
  }
}
