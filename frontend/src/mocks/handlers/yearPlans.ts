import { http, HttpResponse } from 'msw'
import type { PlanAnswers, PupilDecisionInput } from '../../api/types/yearPlans'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import {
  classesOf,
  countOutcomes,
  crowded,
  defaultAnswers,
  planRow,
  planView,
  pupilsOf,
  targetsOf,
} from '../rollover'
import { createYear, describeVacancy, enrollDecided } from '../rolloverCreate'
import type { MockYearPlan } from '../seed/yearPlans'
import { requireAcademicsAccess } from './academics/helpers'
import { invalid, notFound, refuse } from './timetable'

const PUPIL_RULES = ['pass_average', 'below', 'spread', 'last_level', 'unpaid']
const noContent = () => new HttpResponse(null, { status: 204 })

interface Context {
  school: string
  request: Request
  params: Record<string, string>
}

function route(
  method: 'get' | 'post' | 'put' | 'patch' | 'delete',
  path: string,
  run: (context: Context) => Response | Promise<Response>,
) {
  return http[method](`/api/${path}`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error
    return run({ school: auth.schoolId, request, params: params as Record<string, string> })
  })
}

/** Route d'une préparation de l'école. */
const planRoute = (
  method: 'get' | 'post' | 'put' | 'patch' | 'delete',
  path: string,
  run: (plan: MockYearPlan, context: Context) => Response | Promise<Response>,
) =>
  route(method, `year-plans/:plan/${path}`, (context) => {
    const plan = mockDb.yearPlans.find(
      (p) => p.id === context.params.plan && p.school === context.school,
    )
    return plan ? run(plan, context) : notFound()
  })

function start({ school }: Context, source: string, year: string | null): MockYearPlan {
  const now = new Date().toISOString()
  const answers = defaultAnswers(school, source)
  const target = mockDb.years.find((y) => y.id === year)
  const plan: MockYearPlan = {
    id: nextMockUuid('ef000000'),
    school,
    source_year: source,
    year,
    step: year ? 5 : 1,
    answers: target
      ? {
          ...answers,
          label: target.label,
          start_date: target.start_date,
          end_date: target.end_date,
        }
      : answers,
    decisions: new Map(),
    sources: new Map(
      year
        ? classesOf(year).map(({ id, name }) => [
            id,
            classesOf(source).find((c) => c.name === name)?.id ?? null,
          ])
        : [],
    ),
    created_at: now,
    updated_at: now,
  }
  mockDb.yearPlans.push(plan)
  return plan
}

const startPlan = route('post', 'year-plans/', async (context) => {
  const { year } = (await context.request.json()) as { year?: string }
  const years = mockDb.years
    .filter((y) => y.school === context.school)
    .sort((a, b) => b.start_date.localeCompare(a.start_date))
  if (year) {
    const target = years.find((y) => y.id === year && !y.is_archived)
    if (!target) return notFound()
    const source = years.find((y) => y.start_date < target.start_date)
    if (!source) return refuse('Aucune année ne précède celle-ci.', 'no_source_year')
    const known = mockDb.yearPlans.find((p) => p.year === year)
    return HttpResponse.json(planView(known ?? start(context, source.id, year)), { status: 201 })
  }
  const source = years.find((y) => y.is_active) ?? years[0]
  if (!source) return refuse("Créez d'abord une première année scolaire.", 'no_source_year')
  if (mockDb.yearPlans.some((p) => p.school === context.school && !p.year)) {
    return refuse('Une préparation est déjà commencée.', 'plan_already_started')
  }
  const later = years.find((y) => y.start_date > source.start_date)
  if (later) {
    return refuse(
      `L'année ${later.label} existe déjà : activez-la avant de préparer la suivante.`,
      'next_year_exists',
    )
  }
  return HttpResponse.json(planView(start(context, source.id, null)), { status: 201 })
})

const decide = planRoute('put', 'pupils/:student/', async (plan, { request, params }) => {
  const input = (await request.json()) as PupilDecisionInput
  const pupil = pupilsOf(plan).find((p) => p.student === params.student)
  if (!pupil) return notFound()
  if (pupil.is_enrolled) {
    return refuse(
      'Cet élève est déjà réinscrit : changez sa classe sur sa fiche.',
      'already_enrolled',
    )
  }
  const isPlaced = input.outcome === 'ADMITTED' || input.outcome === 'REPEATS'
  const target = targetsOf(plan).find((t) => t.key === input.target)
  const level = mockDb.classrooms.find((c) => c.id === pupil.classroom)!.level
  if (isPlaced && !target) return invalid('target', 'Choisissez une classe.')
  if (isPlaced && (target!.level === level) !== (input.outcome === 'REPEATS')) {
    return invalid('target', 'Cette classe ne va pas avec la décision.')
  }
  const isBelow = pupil.average !== null && pupil.average < plan.answers.pass_average
  if (input.outcome === 'ADMITTED' && isBelow && !input.reason.trim()) {
    return invalid('reason', 'Indiquez pourquoi cet élève passe sous la moyenne demandée.')
  }
  plan.decisions.set(pupil.student, { ...input, target: isPlaced ? input.target : '' })
  return noContent()
})

const listPupils = planRoute('get', 'pupils/', (plan, { request }) => {
  const pupils = pupilsOf(plan)
  const rooms = classesOf(plan.source_year)
  const wanted = new URL(request.url).searchParams.get('classroom')
  const classroom = (rooms.find((c) => c.id === wanted) ?? rooms[0])?.id ?? null
  return HttpResponse.json({
    label: plan.answers.label,
    pass_average: plan.answers.pass_average,
    classrooms: rooms.map(({ id, name, level }) => ({
      id,
      name,
      level,
      counts: countOutcomes(pupils.filter((p) => p.classroom === id)),
    })),
    classroom,
    targets: targetsOf(plan).map(({ key, name, level, capacity }) => ({
      key,
      name,
      level,
      capacity,
      pupils_count: pupils.filter((p) => p.target === key).length,
    })),
    counts: countOutcomes(pupils),
    students: pupils.filter((p) => p.classroom === classroom),
  })
})

export const yearPlanHandlers = [
  route('get', 'year-plans/', ({ school }) =>
    HttpResponse.json({
      results: mockDb.yearPlans.filter((p) => p.school === school).map(planRow),
      years: mockDb.years
        .filter((y) => y.school === school)
        .map(({ id }) => ({
          year: id,
          students_count: mockDb.enrollments.filter((e) => e.academic_year === id).length,
        })),
    }),
  ),
  startPlan,
  planRoute('get', '', (plan) => HttpResponse.json(planView(plan))),
  planRoute('patch', '', async (plan, { request }) => {
    const body = (await request.json()) as { step?: number; answers: Partial<PlanAnswers> }
    if (plan.year && Object.keys(body.answers).some((key) => !PUPIL_RULES.includes(key))) {
      return refuse('Cette année est déjà créée.', 'year_already_created')
    }
    plan.answers = { ...plan.answers, ...body.answers }
    plan.step = body.step ?? plan.step
    return HttpResponse.json(planView(plan))
  }),
  planRoute('delete', '', (plan) => {
    if (plan.year) return refuse('Cette année est déjà créée.', 'year_already_created')
    mockDb.yearPlans = mockDb.yearPlans.filter((p) => p !== plan)
    return noContent()
  }),
  planRoute('post', 'create/', (plan) => {
    if (plan.year) return refuse('Cette année est déjà créée.', 'year_already_created')
    const { blockers } = planView(plan)
    if (blockers.length > 0) return refuse(blockers[0]!.message, 'plan_not_ready')
    return HttpResponse.json(createYear(plan), { status: 201 })
  }),
  listPupils,
  decide,
  planRoute('delete', 'pupils/:student/', (plan, { params }) => {
    plan.decisions.delete(params.student!)
    return noContent()
  }),
  planRoute('post', 'enroll/', (plan) => {
    if (!plan.year) return refuse("Créez d'abord l'année.", 'year_not_created')
    const full = crowded(plan, pupilsOf(plan))
    if (full.length > 0) return refuse(full.join(' '), 'classroom_full')
    return HttpResponse.json(enrollDecided(plan))
  }),
  route('get', 'vacant-posts/', ({ school, request }) => {
    const year = new URL(request.url).searchParams.get('academic_year')
    const isIn = (classroom: string) =>
      !year || mockDb.classrooms.find((c) => c.id === classroom)?.academic_year === year
    return HttpResponse.json({
      results: mockDb.vacantPosts
        .filter((p) => p.school === school && isIn(p.classroom))
        .map(describeVacancy),
    })
  }),
  route('put', 'academics/years/:id/debts/', async ({ school, request, params }) => {
    const year = mockDb.years.find((y) => y.id === params.id && y.school === school)
    if (!year) return notFound()
    if (year.is_active) {
      return refuse("L'année en cours garde ses impayés.", 'year_active')
    }
    year.debts_waived = ((await request.json()) as { waived: boolean }).waived
    return HttpResponse.json(year)
  }),
]
