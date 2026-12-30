import { http, HttpResponse } from 'msw'
import type {
  HonorPeriodKey,
  HonorRollSettingsInput,
  HonorRollTarget,
} from '../../api/types/honorRolls'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'
import {
  currentMinimum,
  findRoll,
  honorRollDetail,
  honorSettings,
  missingSequences,
  publishedNumbers,
} from '../honorRolls'
import { buildMinimalPdfBytes } from '../pdfFixtures'

type Body = HonorRollTarget & { student?: string; reason?: string; students?: string[] }

const refuse = (detail: string, code: string) =>
  HttpResponse.json({ detail, code }, { status: 409 })

const NOT_READY = () =>
  refuse('Le tableau d’honneur de cette période n’est pas encore prêt.', 'honor_roll_not_ready')

/** Droits, puis classe de l'école. */
async function authorize(request: Request, classroom: string | null) {
  const sim = await applySimulation()
  if (sim) return { error: sim }
  const auth = requireFeatureAccess(request, 'grades', 'A')
  if ('error' in auth) return { error: auth.error }
  const { schoolId, user } = auth
  if (!mockDb.classrooms.some((c) => c.id === classroom && c.school === schoolId)) {
    return { error: HttpResponse.json({ detail: 'Introuvable.' }, { status: 404 }) }
  }
  return { schoolId, user }
}

const settingsOf = (school: string) => {
  const active = mockDb.years.find((y) => y.school === school && y.is_active)?.id
  return {
    ...honorSettings(mockDb, school),
    classrooms: mockDb.classrooms
      .filter((c) => c.school === school && c.academic_year === active)
      .map((c) => ({
        id: c.id,
        name: c.name,
        min_average: mockDb.classHonorMinimums.get(c.id) ?? null,
      })),
  }
}

function saveSettings(school: string, input: HonorRollSettingsInput) {
  const { classrooms = [], ...changes } = input
  mockDb.honorRollSettings.set(school, { ...honorSettings(mockDb, school), ...changes })
  for (const { id, min_average } of classrooms) {
    if (min_average === null) mockDb.classHonorMinimums.delete(id)
    else mockDb.classHonorMinimums.set(id, min_average)
  }
}

export const honorRollHandlers = [
  http.get('/api/honor-rolls/', async ({ request }) => {
    const params = new URL(request.url).searchParams
    const classroom = params.get('classroom')
    const auth = await authorize(request, classroom)
    if (auth.error) return auth.error
    const period = (params.get('period') ?? undefined) as HonorPeriodKey | undefined
    return HttpResponse.json(honorRollDetail(mockDb, auth.schoolId, classroom!, period))
  }),

  http.get('/api/honor-rolls/settings/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    return 'error' in auth ? auth.error : HttpResponse.json(settingsOf(auth.schoolId))
  }),

  http.patch('/api/honor-rolls/settings/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error
    saveSettings(auth.schoolId, (await request.json()) as HonorRollSettingsInput)
    return HttpResponse.json(settingsOf(auth.schoolId))
  }),

  http.post('/api/honor-rolls/:action/', async ({ request, params }) => {
    const body = (await request.json()) as Body
    const auth = await authorize(request, body.classroom)
    if (auth.error) return auth.error
    const { schoolId: school, user } = auth
    const { classroom, period } = body
    const detail = () => honorRollDetail(mockDb, school, classroom, period)
    const roll = findRoll(mockDb, classroom, period)

    if (params.action === 'apply') {
      if (missingSequences(period, publishedNumbers(mockDb, classroom)).length) return NOT_READY()
      const min_average = currentMinimum(mockDb, school, classroom)
      if (roll) roll.min_average = min_average
      else mockDb.honorRolls.push({ school, classroom, period, min_average, removals: [] })
      return HttpResponse.json(detail())
    }
    if (!roll) return NOT_READY()
    if (params.action === 'print') return print(detail(), body.students)
    const index = roll.removals.findIndex((removal) => removal.student === body.student)
    if (params.action === 'restore') {
      if (index < 0) return refuse('Cet élève n’est pas retiré.', 'not_removed')
      roll.removals.splice(index, 1)
      return HttpResponse.json(detail())
    }
    if (index >= 0) return refuse('Cet élève est déjà retiré.', 'already_removed')
    roll.removals.push({
      student: body.student!,
      reason: body.reason!.trim(),
      removed_at: new Date().toISOString(),
      removed_by_name: `${user.first_name} ${user.last_name}`.trim(),
    })
    return HttpResponse.json(detail())
  }),
]

function print(roll: ReturnType<typeof honorRollDetail>, students?: string[]) {
  const pupils = roll.entries.filter((e) => !students || students.includes(e.student))
  if (pupils.length === 0) {
    return refuse('Aucun élève n’est au tableau d’honneur.', 'empty_honor_roll')
  }
  const lines = pupils.map((p) => `${p.last_name} ${p.first_name} : ${p.average} / 20`)
  const title = `Tableau d'honneur ${roll.classroom_name}, ${roll.period_label}`
  return new HttpResponse(buildMinimalPdfBytes([title, ...lines]).buffer as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="tableaux-honneur-${roll.classroom_name}-${roll.period.toLowerCase()}.pdf"`,
    },
  })
}
