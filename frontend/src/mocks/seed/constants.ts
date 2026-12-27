import type { LanguageSection } from '../../api/types/teachersSubjects'
import type { UserRole } from '../../types/auth'

export const DEMO_PASSWORD = 'DemoPassword2026!'

export const DEMO_VALID_RESET_TOKEN = 'demo-reset-token-valid'

export const SCHOOL_A_ID = '11111111-1111-4111-8111-111111111101'

export const SCHOOL_B_ID = '11111111-1111-4111-8111-111111111102'

export const SCHOOL_C_ID = '11111111-1111-4111-8111-111111111103'

export const DEMO_CHILD_SCHOOL_C = { first_name: 'Junior', last_name: 'Tchoumi' }

export const FIRST_NAMES_M = [
  'Jean',
  'Paul',
  'Pierre',
  'Emmanuel',
  'Samuel',
  'Patrick',
  'Hervé',
  'Boris',
]

export const FIRST_NAMES_F = [
  'Marie',
  'Grace',
  'Esther',
  'Chantal',
  'Sandrine',
  'Pauline',
  'Nadège',
  'Carine',
]

export const LAST_NAMES = ['Nkomo', 'Mballa', 'Ngo', 'Fotso', 'Kamga', 'Tchoumi', 'Ewane', 'Fouda']

export const FRENCH_SUBJECTS: ReadonlyArray<readonly [string, number]> = [
  ['Mathématiques', 3],
  ['Français', 3],
  ['Sciences', 2],
  ['Histoire-Géographie', 2],
  ['Éducation civique', 1],
]

export const ENGLISH_SUBJECTS: ReadonlyArray<readonly [string, number]> = [
  ['English', 3],
  ['Reading', 2],
  ['Writing', 2],
  ['Grammar', 2],
  ['Phonics', 1],
]

export const STANDARD_SUBJECT_CATALOG: ReadonlyArray<{
  name: string
  coefficient: number
  section: LanguageSection
}> = [
  ...FRENCH_SUBJECTS.map(([name, coefficient]) => ({ name, coefficient, section: 'FR' as const })),
  ...ENGLISH_SUBJECTS.map(([name, coefficient]) => ({ name, coefficient, section: 'EN' as const })),
]

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function deterministicUuid(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, '0')
  return `${prefix}-0000-4000-8000-${hex}`
}

export const LEVEL_NAMES = ['CP1', 'CP2', 'CE1', 'CE2', 'CM1', 'CM2'] as const

/** Évolution de la moyenne, de la séquence 1 à la 5, selon le profil de l'élève. */
export const GRADE_TRENDS: ReadonlyArray<readonly number[]> = [
  [0, 1, 0.25, 1.75, 3], // progresse malgré un creux
  [0, -1.25, -0.5, 1, 1.75], // se reprend au deuxième trimestre
  [0, 0.5, 0.75, 0.5, 1],
  [0, 0.75, -0.75, -1.5, -0.5],
  [0, -0.5, 0.5, 0, 0.75],
]

export const SEQUENCE_DATES: ReadonlyArray<readonly [string, string]> = [
  ['2025-09-01', '2025-10-24'],
  ['2025-10-27', '2025-12-19'],
  ['2026-01-05', '2026-02-13'],
  ['2026-02-16', '2026-03-27'],
  ['2026-03-30', '2026-05-08'],
  ['2026-05-11', '2026-06-30'],
]

/** Travaille dans deux écoles, et une troisième attend sa réponse. */
export const DEMO_TEACHER_TWO_SCHOOLS = 'enseignant.ce1.fr@ecole-demo-a.test'

/** Enseigne aux Palmiers et a deux enfants, l'un aux Palmiers, l'autre à Horizon. */
export const DEMO_PARENT_TEACHER = 'enseignant.cm1.fr@ecole-demo-a.test'

/** Dirige et enseigne aux Palmiers, tient la caisse à Horizon, et a deux enfants. */
export const DEMO_DIRECTOR_TEACHER = 'directeur@ecole-demo-a.test'

/** Tient la caisse des Palmiers, où son enfant est inscrit. */
export const DEMO_CASHIER_PARENT = 'caisse.parent@ecole-demo-a.test'

export const DEMO_ACCOUNT_PRESETS: ReadonlyArray<{
  role: UserRole
  label: string
  email: string
  schoolName: string
}> = [
  {
    role: 'SCHOOL_ADMIN',
    label: "Administrateur d'école",
    email: 'admin@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'TEACHER',
    label: 'Enseignant (CP1 / CP2)',
    email: 'enseignant.cp1.fr@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'TEACHER',
    label: 'Enseignant (2 écoles)',
    email: DEMO_TEACHER_TWO_SCHOOLS,
    schoolName: '[DEMO] École Les Palmiers et École Horizon',
  },
  {
    role: 'CASHIER',
    label: 'Caissier',
    email: 'caisse@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'PARENT',
    label: 'Parent',
    email: 'parent@ecole-demo-a.test',
    schoolName: '[DEMO] École Les Palmiers',
  },
  {
    role: 'TEACHER',
    label: 'Parent et enseignant',
    email: DEMO_PARENT_TEACHER,
    schoolName: '[DEMO] École Les Palmiers et École Horizon',
  },
  {
    role: 'SCHOOL_ADMIN',
    label: 'Direction, enseignant et caisse',
    email: DEMO_DIRECTOR_TEACHER,
    schoolName: '[DEMO] École Les Palmiers et École Horizon',
  },
  {
    role: 'CASHIER',
    label: 'Caisse et parent',
    email: DEMO_CASHIER_PARENT,
    schoolName: '[DEMO] École Les Palmiers',
  },
]
