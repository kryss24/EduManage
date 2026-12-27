import type { PlatformSchoolDto, PlatformStep } from '../../../api/types/platform'
import { plural } from '../charts/chartFormat'

const DAY_MS = 86_400_000
const NEAR_LIMIT = 0.9
const QUIET_DAYS = 7
const STUCK_DAYS = 14
/** En dessous, un écart entre écoles tient souvent au hasard. */
export const RELIABLE_SCHOOLS = 20

export const STEPS: { key: PlatformStep; label: string }[] = [
  { key: 'classrooms', label: 'Première classe créée' },
  { key: 'students', label: 'Premier élève inscrit' },
  { key: 'teachers', label: 'Premier enseignant ajouté' },
  { key: 'grades', label: 'Premières notes saisies' },
  { key: 'payment', label: 'Premier paiement reçu' },
  { key: 'results', label: 'Premiers résultats publiés' },
  { key: 'parent', label: 'Premier parent connecté' },
]

export const daysBetween = (from: string, to: string | number) =>
  Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS))

export const isInUse = (school: PlatformSchoolDto, now: number) =>
  school.last_activity_at !== null && daysBetween(school.last_activity_at, now) < QUIET_DAYS

export const stepsDone = (school: PlatformSchoolDto) =>
  STEPS.filter(({ key }) => school.steps[key] !== null).length

const nextStep = (school: PlatformSchoolDto) => STEPS.find(({ key }) => school.steps[key] === null)

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2)
}

const share = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 100))

export function activation(schools: PlatformSchoolDto[], now: number) {
  const active = schools.filter((school) => school.is_active)
  const inUse = (list: PlatformSchoolDto[]) =>
    share(list.filter((school) => isInUse(school, now)).length, list.length)
  return STEPS.map(({ key, label }) => {
    const reached = active.filter((school) => school.steps[key] !== null)
    return {
      key,
      label,
      reached: reached.length,
      medianDays: median(reached.map((school) => daysBetween(school.created_at, school.steps[key]!))),
      /** Part des écoles encore actives cette semaine, avec et sans cette étape. */
      inUseWith: inUse(reached),
      inUseWithout: inUse(active.filter((school) => school.steps[key] === null)),
    }
  })
}

export type StepInsight = ReturnType<typeof activation>[number]

/** Le déclic : l'étape qui sépare le mieux les écoles qui restent de celles qui s'arrêtent. */
export function turningPoint(steps: StepInsight[]): StepInsight | null {
  let best: StepInsight | null = null
  const gap = (step: StepInsight) =>
    step.inUseWith === null || step.inUseWithout === null ? 0 : step.inUseWith - step.inUseWithout
  for (const step of steps) if (gap(step) > (best ? gap(best) : 0)) best = step
  return best
}

/** Ce qui mérite un appel, le plus urgent d'abord. */
export function warnings(school: PlatformSchoolDto, now: number): string[] {
  if (!school.is_active) return []
  const near = (count: number, limit: number | null) => limit !== null && count >= limit * NEAR_LIMIT
  const age = daysBetween(school.created_at, now)
  const next = nextStep(school)
  const quiet = school.last_activity_at ? daysBetween(school.last_activity_at, now) : age
  const isStuck = next !== undefined && age >= STUCK_DAYS && !isInUse(school, now)
  return [
    ...(quiet >= QUIET_DAYS ? [`ne s’en sert plus depuis ${plural(quiet, 'jour')}`] : []),
    ...(isStuck ? [`s’est arrêtée avant : ${next.label.toLowerCase()}`] : []),
    ...(school.academic_year_label ? [] : ['n’a pas encore d’année scolaire active']),
    ...(near(school.students_count, school.students_limit)
      ? [`a ${school.students_count} élèves sur ${school.students_limit} permis`]
      : []),
    ...(near(school.classrooms_count, school.classrooms_limit)
      ? [`a ${school.classrooms_count} classes sur ${school.classrooms_limit} permises`]
      : []),
  ]
}
