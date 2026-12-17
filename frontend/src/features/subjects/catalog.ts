import type { LanguageSection } from '../../api/types/teachersSubjects'

export interface CatalogSubjectItem {
  name: string
  defaultCoefficient: number
  section: LanguageSection
}

export const SUBJECT_CATALOG: readonly CatalogSubjectItem[] = [
  { name: 'Mathématiques', defaultCoefficient: 3, section: 'FR' },
  { name: 'Français', defaultCoefficient: 3, section: 'FR' },
  { name: 'Sciences', defaultCoefficient: 2, section: 'FR' },
  { name: 'Histoire-Géographie', defaultCoefficient: 2, section: 'FR' },
  { name: 'Éducation civique', defaultCoefficient: 1, section: 'FR' },
  { name: 'English', defaultCoefficient: 3, section: 'EN' },
  { name: 'Reading', defaultCoefficient: 2, section: 'EN' },
  { name: 'Writing', defaultCoefficient: 2, section: 'EN' },
  { name: 'Grammar', defaultCoefficient: 2, section: 'EN' },
  { name: 'Phonics', defaultCoefficient: 1, section: 'EN' },
]
