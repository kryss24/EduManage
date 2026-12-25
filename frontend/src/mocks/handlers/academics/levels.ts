import { http, HttpResponse } from 'msw'
import type { LevelDto } from '../../../api/generated/schema'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { validateOrdering, applySort, paginate } from '../../helpers'
import { requireAcademicsAccess } from './helpers'

export const levelHandlers = [
  // ---- Niveaux ----
  http.get('/api/academics/levels/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'L')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['order', 'name'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.levels.filter((l) => l.school === auth.schoolId)
    items = applySort(items, orderingOrErr ?? 'order', {
      order: (l) => l.order,
      name: (l) => l.name.toLowerCase(),
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.post('/api/academics/levels/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as { name?: string; order?: number }
    const name = (body.name ?? '').trim()
    if (!name) {
      return HttpResponse.json({ name: ['Ce champ est obligatoire.'] }, { status: 400 })
    }

    const schoolLevels = mockDb.levels.filter((l) => l.school === auth.schoolId)
    if (schoolLevels.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
      return HttpResponse.json(
        { name: ['Un niveau avec ce nom existe déjà pour cette école.'] },
        { status: 400 },
      )
    }

    let order = body.order
    if (order !== undefined) {
      if (order <= 0) {
        return HttpResponse.json(
          { order: ["L'ordre doit être un entier positif supérieur à 0."] },
          { status: 400 },
        )
      }
      if (schoolLevels.some((l) => l.order === order)) {
        return HttpResponse.json(
          { order: ['Un niveau avec cet ordre existe déjà pour cette école.'] },
          { status: 400 },
        )
      }
    } else {
      order = schoolLevels.reduce((max, l) => Math.max(max, l.order), 0) + 1
    }

    const now = new Date().toISOString()
    const created: LevelDto = {
      id: nextMockUuid('44444444'),
      school: auth.schoolId,
      name,
      order,
      created_at: now,
      updated_at: now,
    }
    mockDb.levels.push(created)
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch('/api/academics/levels/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'E')
    if ('error' in auth) return auth.error

    const level = mockDb.levels.find((l) => l.id === params.id && l.school === auth.schoolId)
    if (!level) {
      return HttpResponse.json({ detail: 'Niveau introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as { name?: string; order?: number }
    const name = (body.name ?? level.name).trim()
    const order = body.order ?? level.order

    const others = mockDb.levels.filter((l) => l.school === auth.schoolId && l.id !== level.id)
    if (others.some((l) => l.name.toLowerCase() === name.toLowerCase())) {
      return HttpResponse.json(
        { name: ['Un niveau avec ce nom existe déjà pour cette école.'] },
        { status: 400 },
      )
    }
    if (order <= 0) {
      return HttpResponse.json(
        { order: ["L'ordre doit être un entier positif supérieur à 0."] },
        { status: 400 },
      )
    }
    if (others.some((l) => l.order === order)) {
      return HttpResponse.json(
        { order: ['Un niveau avec cet ordre existe déjà pour cette école.'] },
        { status: 400 },
      )
    }

    level.name = name
    level.order = order
    level.updated_at = new Date().toISOString()

    // Synchroniser level_name sur les classes liées
    for (const c of mockDb.classrooms) {
      if (c.level === level.id) {
        c.level_name = name
      }
    }

    return HttpResponse.json(level)
  }),

  http.delete('/api/academics/levels/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireAcademicsAccess(request, 'A')
    if ('error' in auth) return auth.error

    const level = mockDb.levels.find((l) => l.id === params.id && l.school === auth.schoolId)
    if (!level) {
      return HttpResponse.json({ detail: 'Niveau introuvable.' }, { status: 404 })
    }
    if (mockDb.classrooms.some((c) => c.level === level.id)) {
      return HttpResponse.json(
        {
          detail: 'Impossible de supprimer ce niveau car des classes y sont rattachées.',
          code: 'level_has_classrooms',
        },
        { status: 409 },
      )
    }

    mockDb.levels = mockDb.levels.filter((l) => l.id !== level.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
