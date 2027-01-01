import type { PlanAnswers, PupilDecisionInput } from '../../api/types/yearPlans'
import type { LanguageSection } from '../../api/types/teachersSubjects'

export interface MockYearPlan {
  id: string
  school: string
  source_year: string
  year: string | null
  step: number
  answers: PlanAnswers
  decisions: Map<string, PupilDecisionInput>
  /** Classe créée : classe d'origine */
  sources: Map<string, string | null>
  created_at: string
  updated_at: string
}

export interface MockVacantPost {
  school: string
  classroom: string
  source: string
  section: LanguageSection
  with_lessons: boolean
}
