import type { PreviousCardDto } from '../../api/types/badges'

/** Carte en service d'un élève ; absente : la première, jamais remplacée. */
export interface MockCard {
  code: string
  created_at: string
  previous: PreviousCardDto[]
}
