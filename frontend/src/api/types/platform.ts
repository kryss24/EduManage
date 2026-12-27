import type { ModuleKey } from '../../config/modules'
import type { SchoolPlan } from './schoolsUsers'

/** Premières fois qui comptent dans la vie d'une école, dans l'ordre habituel. */
export type PlatformStep =
  | 'classrooms'
  | 'students'
  | 'teachers'
  | 'grades'
  | 'payment'
  | 'results'
  | 'parent'

export type PlatformRole = 'SCHOOL_ADMIN' | 'TEACHER' | 'CASHIER' | 'PARENT'

export interface PlatformRoleUsageDto {
  role: PlatformRole
  accounts_count: number
  /** Personnes différentes qui se sont servies de l'application, semaine par semaine. */
  weekly_active: number[]
}

/** Sur 30 jours, toutes écoles confondues. */
export interface PlatformModuleUsageDto {
  module: ModuleKey
  schools_count: number
  actions_count: number
  errors_count: number
  /** 95 % des réponses arrivent en moins de temps ; `null` sans mesure. */
  response_ms: number | null
}

/** Effectifs d'une école, sans aucun nom d'élève ni montant. */
export interface PlatformSchoolDto {
  id: string
  name: string
  city: string
  currency: string
  timezone: string
  plan: SchoolPlan
  is_active: boolean
  /** Année active ; `null` si l'école n'en a pas encore. */
  academic_year_label: string | null
  classrooms_count: number
  students_count: number
  teachers_count: number
  /** Limites de l'offre ; `null` : illimité. */
  classrooms_limit: number | null
  students_limit: number | null
  created_at: string
  /** Dernière action d'une personne de l'école ; `null` si aucune. */
  last_activity_at: string | null
  /** Personnes actives ces 7 derniers jours. */
  active_users_count: number
  /** Date de chaque première fois ; `null` si elle n'est pas encore arrivée. */
  steps: Record<PlatformStep, string | null>
}

export interface PlatformDashboardDto {
  active_schools_count: number
  inactive_schools_count: number
  /** Élèves inscrits dans l'année active des écoles actives. */
  students_count: number
  /** Personnes : un enseignant de deux écoles compte une fois. */
  teachers_count: number
  /** Comptes de parents, un par personne. */
  parents_count: number
  schools: PlatformSchoolDto[]
  /** Lundi de chacune des 12 dernières semaines, la plus récente à la fin. */
  weeks: string[]
  roles: PlatformRoleUsageDto[]
  modules: PlatformModuleUsageDto[]
  /** Actions sur 30 jours : 7 jours (lundi d'abord) × 6 tranches de 4 heures (0 h d'abord). */
  busy_hours: number[][]
}
