import type {
  OutcomeCounts,
  PlanAnswers,
  PlanClass,
  SourceClass,
  YearPlanDto,
} from '../../api/types/yearPlans'

export const STEPS = [
  { id: '1', label: '1. Année', name: 'Année' },
  { id: '2', label: '2. Classes', name: 'Classes' },
  { id: '3', label: '3. Enseignants', name: 'Enseignants' },
  { id: '4', label: '4. Pension', name: 'Pension' },
  { id: '5', label: '5. Élèves', name: 'Élèves' },
  { id: '6', label: '6. Mise en route', name: 'Mise en route' },
]

export interface StepProps {
  plan: YearPlanDto
  /** Réponses enregistrées, avec les changements pas encore envoyés */
  answers: PlanAnswers
  change: (part: Partial<PlanAnswers>) => void
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString('fr-FR')} ${count > 1 ? many : one}`

/** Classes créées, dans l'ordre affiché. */
export const keptClasses = (answers: PlanAnswers): PlanClass[] =>
  answers.keep_classes ? answers.classes.filter((item) => item.kept) : []

const sourceOf = (plan: YearPlanDto, item: PlanClass): SourceClass | undefined =>
  plan.source_classes.find((source) => source.id === item.source)

export const subjectsCount = (plan: YearPlanDto, answers: PlanAnswers) =>
  keptClasses(answers).reduce((total, item) => {
    const source = sourceOf(plan, item)
    return total + (source ? source.fr_subjects + source.en_subjects : 0)
  }, 0)

/** Enseignant retenu pour une classe et une section, ou `null` : à pourvoir. */
export const teacherFor = (answers: PlanAnswers, classroom: string, section: 'FR' | 'EN') =>
  answers.keep_teachers
    ? (answers.posts.find((p) => p.classroom === classroom && p.section === section)?.teacher ??
      null)
    : null

export function postsSummary(plan: YearPlanDto, answers: PlanAnswers) {
  const summary = { filled: 0, vacant: 0, lessons: 0, waiting: 0 }
  for (const item of keptClasses(answers)) {
    const source = sourceOf(plan, item)
    for (const section of ['FR', 'EN'] as const) {
      const lessons = source?.[section === 'FR' ? 'fr_lessons' : 'en_lessons'] ?? 0
      const hasTeacher = teacherFor(answers, item.key, section) !== null
      summary[hasTeacher ? 'filled' : 'vacant'] += 1
      summary.lessons += lessons
      if (!hasTeacher) summary.waiting += lessons
    }
  }
  return summary
}

/** Même calcul que le serveur : à la centaine de francs la plus proche. */
export const raisedFee = (total: number, answers: PlanAnswers) =>
  answers.raise_unit === 'AMOUNT'
    ? total + answers.raise_value
    : Math.floor((total * (100 + answers.raise_value) + 5000) / 10_000) * 100

export interface FeeRow {
  key: string
  name: string
  before: number
  after: number
}

/** Une ligne par classe reprise dont la pension est fixée. */
export function feeRows(plan: YearPlanDto, answers: PlanAnswers): FeeRow[] {
  return keptClasses(answers).flatMap((item) => {
    const before = sourceOf(plan, item)?.fee_total
    if (!before) return []
    const chosen = answers.fee_amounts.find((row) => row.classroom === item.key)?.amount
    const after = answers.fees === 'RAISE' ? (chosen ?? raisedFee(before, answers)) : before
    return [{ key: item.key, name: item.name, before, after }]
  })
}

/** Nombre de dates à donner : la classe qui a le plus de tranches. */
export const installmentsNeeded = (plan: YearPlanDto, answers: PlanAnswers) =>
  Math.max(0, ...keptClasses(answers).map((c) => sourceOf(plan, c)?.installments_count ?? 0))

export function describeCounts(counts: OutcomeCounts, withUndecided = true): string {
  const parts = [
    [counts.admitted, 'admis', 'admis'],
    [counts.repeats, 'redouble', 'redoublent'],
    [counts.leaves, 'quitte l’école', 'quittent l’école'],
    [withUndecided ? counts.undecided : 0, 'à décider', 'à décider'],
  ] as const
  const shown = parts.filter(([count]) => count > 0)
  return shown.map(([count, one, many]) => plural(count, one, many)).join(', ') || 'Aucun élève'
}
