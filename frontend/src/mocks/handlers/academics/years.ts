import { http, HttpResponse } from 'msw'
import type { AcademicYearDto } from '../../../api/generated/schema'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { validateOrdering, applySort, paginate } from '../../helpers'
import { requireAcademicsAccess } from './helpers'

export const yearHandlers = [
  // ---- Contexte scolaire ----
  http.get('/api/academics/context/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const activeYear = mockDb.years.find((y) => y.school === auth.schoolId && y.is_active) ?? null
    const sequences = activeYear
      ? mockDb.sequences
          .filter((s) => s.academic_year === activeYear.id)
          .sort((a, b) => a.number - b.number)
      : []

    // Choisit la séquence contenant la date simulée ou, hors année scolaire, la dernière
    const today = new Date().toISOString().slice(0, 10)
    const currentSequence =
      sequences.find((s) => s.start_date <= today && today <= s.end_date) ??
      sequences.at(-1) ??
      null

    const levels = mockDb.levels
      .filter((l) => l.school === auth.schoolId)
      .sort((a, b) => a.order - b.order)

    return HttpResponse.json({
      active_year: activeYear,
      sequences,
      current_sequence: currentSequence,
      levels,
    })
  }),

  // ---- Années scolaires ----
  http.get('/api/academics/years/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['start_date', 'label'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.years.filter((y) => y.school === auth.schoolId)
    const isActiveParam = url.searchParams.get('is_active')
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      items = items.filter((y) => y.is_active === (isActiveParam === 'true'))
    }
    const isArchivedParam = url.searchParams.get('is_archived')
    if (isArchivedParam === 'true' || isArchivedParam === 'false') {
      items = items.filter((y) => y.is_archived === (isArchivedParam === 'true'))
    }
    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter((y) => y.label.toLowerCase().includes(search))
    }

    items = applySort(items, orderingOrErr ?? '-start_date', {
      start_date: (y) => y.start_date,
      label: (y) => y.label.toLowerCase(),
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.post('/api/academics/years/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      label?: string
      start_date?: string
      end_date?: string
    }
    const label = (body.label ?? '').trim()
    const start_date = body.start_date ?? ''
    const end_date = body.end_date ?? ''

    if (!label) {
      return HttpResponse.json({ label: ['Ce champ est obligatoire.'] }, { status: 400 })
    }
    if (!start_date || !end_date || end_date <= start_date) {
      return HttpResponse.json(
        { end_date: ['La date de fin doit être postérieure à la date de début.'] },
        { status: 400 },
      )
    }

    const schoolYears = mockDb.years.filter((y) => y.school === auth.schoolId)
    if (schoolYears.some((y) => y.label.toLowerCase() === label.toLowerCase())) {
      return HttpResponse.json(
        { label: ['Une année scolaire avec ce libellé existe déjà pour cette école.'] },
        { status: 400 },
      )
    }
    if (schoolYears.some((y) => y.start_date <= end_date && y.end_date >= start_date)) {
      return HttpResponse.json(
        { detail: "Les dates chevauchent une autre année scolaire de l'école." },
        { status: 400 },
      )
    }

    const now = new Date().toISOString()
    const created: AcademicYearDto = {
      id: nextMockUuid('22222222'),
      school: auth.schoolId,
      label,
      start_date,
      end_date,
      is_active: false,
      is_archived: false,
      created_at: now,
      updated_at: now,
    }
    mockDb.years.push(created)
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch('/api/academics/years/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        {
          detail: 'Cette année scolaire est archivée et ne peut plus être modifiée.',
          code: 'year_archived',
        },
        { status: 409 },
      )
    }

    const body = (await request.json()) as Partial<AcademicYearDto>
    const label = (body.label ?? year.label).trim()
    const start_date = body.start_date ?? year.start_date
    const end_date = body.end_date ?? year.end_date

    if (end_date <= start_date) {
      return HttpResponse.json(
        { end_date: ['La date de fin doit être postérieure à la date de début.'] },
        { status: 400 },
      )
    }
    const others = mockDb.years.filter((y) => y.school === auth.schoolId && y.id !== year.id)
    if (others.some((y) => y.label.toLowerCase() === label.toLowerCase())) {
      return HttpResponse.json(
        { label: ['Une année scolaire avec ce libellé existe déjà pour cette école.'] },
        { status: 400 },
      )
    }
    if (others.some((y) => y.start_date <= end_date && y.end_date >= start_date)) {
      return HttpResponse.json(
        { detail: "Les dates chevauchent une autre année scolaire de l'école." },
        { status: 400 },
      )
    }

    year.label = label
    year.start_date = start_date
    year.end_date = end_date
    year.updated_at = new Date().toISOString()
    return HttpResponse.json(year)
  }),

  http.delete('/api/academics/years/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: 'Cette année scolaire est archivée.', code: 'year_archived' },
        { status: 409 },
      )
    }
    const hasDeps =
      mockDb.sequences.some((s) => s.academic_year === year.id) ||
      mockDb.classrooms.some((c) => c.academic_year === year.id)
    if (hasDeps) {
      return HttpResponse.json(
        {
          detail:
            'Impossible de supprimer cette année scolaire car des séquences ou des classes y sont rattachées.',
          code: 'year_has_dependencies',
        },
        { status: 409 },
      )
    }

    mockDb.years = mockDb.years.filter((y) => y.id !== year.id)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/academics/years/:id/activate/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_archived) {
      return HttpResponse.json(
        { detail: "Impossible d'activer une année scolaire archivée.", code: 'year_archived' },
        { status: 409 },
      )
    }

    for (const y of mockDb.years) {
      if (y.school === auth.schoolId) {
        y.is_active = y.id === year.id
      }
    }
    year.updated_at = new Date().toISOString()
    return HttpResponse.json(year)
  }),

  http.post('/api/academics/years/:id/archive/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const year = mockDb.years.find((y) => y.id === params.id && y.school === auth.schoolId)
    if (!year) {
      return HttpResponse.json({ detail: 'Année scolaire introuvable.' }, { status: 404 })
    }
    if (year.is_active) {
      return HttpResponse.json(
        {
          detail:
            "Impossible d'archiver l'année scolaire active. Veuillez activer d'abord une autre année scolaire.",
          code: 'conflict',
        },
        { status: 409 },
      )
    }

    year.is_archived = true
    year.updated_at = new Date().toISOString()
    return HttpResponse.json(year)
  }),
]
