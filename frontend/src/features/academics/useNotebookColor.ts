import { useLevelsQuery } from './hooks'

// Couvertures des cahiers, attribuées dans l'ordre des niveaux de l'établissement.
const NOTEBOOK_COLORS = ['#c2412d', '#1f6b48', '#0b4a9a', '#a8620c', '#5a4b94', '#0f6e7c']

/** Renvoie la couleur de cahier d'un niveau, identique sur toutes les pages. */
export function useNotebookColor(): (levelId: string | undefined) => string {
  const levels = useLevelsQuery({ page_size: 50, ordering: 'order' }).data?.results ?? []
  return (levelId) => {
    const index = levels.findIndex((level) => level.id === levelId)
    return NOTEBOOK_COLORS[Math.max(0, index) % NOTEBOOK_COLORS.length]!
  }
}
