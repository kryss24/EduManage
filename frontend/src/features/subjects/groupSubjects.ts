import type { SubjectDto } from '../../api/types/teachersSubjects'

export interface SubjectGroup {
  key: string
  name: string
  subjects: SubjectDto[]
}

/**
 * Regroupe les matières de même nom enseignées dans plusieurs classes.
 * `classroomIds` donne l'ordre d'affichage des classes dans chaque groupe.
 */
export function groupSubjectsByName(
  subjects: SubjectDto[],
  classroomIds: string[],
): SubjectGroup[] {
  const rank = new Map(classroomIds.map((id, index) => [id, index]))
  const groups = new Map<string, SubjectGroup>()

  for (const subject of subjects) {
    const key = subject.name.trim().toLocaleLowerCase('fr')
    const group = groups.get(key)
    if (group) group.subjects.push(subject)
    else groups.set(key, { key, name: subject.name.trim(), subjects: [subject] })
  }

  const rankOf = (subject: SubjectDto) => rank.get(subject.classroom) ?? classroomIds.length
  for (const group of groups.values()) {
    group.subjects.sort((a, b) => rankOf(a) - rankOf(b))
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** « 3 » si le coefficient est le même partout, « 2 à 4 » sinon. */
export function formatCoefficientRange(subjects: SubjectDto[]): string {
  const values = subjects.map((subject) => subject.coefficient)
  const min = Math.min(...values)
  const max = Math.max(...values)
  return min === max ? String(min) : `${min} à ${max}`
}
