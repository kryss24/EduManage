import { useParentSchoolsQuery } from './hooks'

/** Encre et fond de l'étiquette ; l'orange et le rouge gardent leur propre sens. */
const COLORS = [
  { ink: '#003472', paper: '#d8e2ff' },
  { ink: '#14532d', paper: '#e3f3e8' },
  { ink: '#6b2a5b', paper: '#f7e6f2' },
  { ink: '#5f4300', paper: '#fbf0d0' },
]

/** « École Les Palmiers » devient « Les Palmiers », pour les onglets étroits. */
export function shortSchoolName(name: string): string {
  return name.replace(/^\[DEMO\]\s*/, '').replace(/^(groupe scolaire|école|ecole)\s+(?=\S)/i, '')
}

/** Écoles du parent. Chacune garde sa couleur sur toutes les pages. */
export function useParentSchools() {
  const { data } = useParentSchoolsQuery()
  const schools = data?.results ?? []
  const colorOf = (schoolId: string) =>
    COLORS[
      Math.max(
        0,
        schools.findIndex((s) => s.id === schoolId),
      ) % COLORS.length
    ]!
  return { schools, hasSeveral: schools.length > 1, colorOf }
}
