import { http, HttpResponse } from 'msw'
import type { FirstAdminInput, SchoolPlan, SchoolDto } from '../../../api/types/schoolsUsers'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess, validateOrdering, applySort, paginate } from '../../helpers'
import { VALID_PLANS } from './helpers'

export const schoolHandlers = [
  // ---- Écoles (SUPER_ADMIN uniquement) ----
  http.get('/api/schools/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, ['name', 'city', 'created_at'])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = [...mockDb.schools]

    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter(
        (s) => s.name.toLowerCase().includes(search) || s.city.toLowerCase().includes(search),
      )
    }

    const isActiveParam = url.searchParams.get('is_active')
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      items = items.filter((s) => s.is_active === (isActiveParam === 'true'))
    }

    const plan = url.searchParams.get('plan')
    if (plan) {
      items = items.filter((s) => s.plan === plan)
    }

    items = applySort(items, orderingOrErr ?? 'name', {
      name: (s) => s.name.toLowerCase(),
      city: (s) => s.city.toLowerCase(),
      created_at: (s) => s.created_at,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.get('/api/schools/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const school = mockDb.schools.find((s) => s.id === params.id)
    if (!school) {
      return HttpResponse.json({ detail: 'École introuvable.' }, { status: 404 })
    }
    return HttpResponse.json(school)
  }),

  http.post('/api/schools/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      name?: string
      city?: string
      plan?: SchoolPlan
      currency?: string
      timezone?: string
      is_active?: boolean
      admin?: FirstAdminInput
    }

    const name = (body.name ?? '').trim()
    const city = (body.city ?? '').trim()
    const plan = body.plan ?? 'STARTER'
    const currency = (body.currency ?? 'XAF').trim().toUpperCase()
    const timezone = (body.timezone ?? 'Africa/Douala').trim()

    const fieldErrors: Record<string, string[]> = {}
    if (!name) fieldErrors.name = ['Le nom de l’école est obligatoire.']
    if (!city) fieldErrors.city = ['La ville est obligatoire.']
    if (!VALID_PLANS.includes(plan)) fieldErrors.plan = ['Formule invalide.']
    if (!/^[A-Z]{3}$/.test(currency)) fieldErrors.currency = ['Code devise sur 3 lettres attendu.']
    if (!timezone) fieldErrors.timezone = ['Le fuseau horaire est obligatoire.']
    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const adminEmail = body.admin?.email.trim().toLowerCase()
    if (adminEmail && mockDb.users.some((u) => u.email.toLowerCase() === adminEmail)) {
      return HttpResponse.json(
        { admin: { email: ['Cette adresse e-mail est déjà utilisée.'] } },
        { status: 400 },
      )
    }

    if (mockDb.schools.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      return HttpResponse.json(
        {
          detail: 'Une école avec ce nom existe déjà.',
          code: 'school_name_taken',
          name: ['Une école avec ce nom existe déjà.'],
        },
        { status: 409 },
      )
    }

    const now = new Date().toISOString()
    const created: SchoolDto = {
      id: nextMockUuid('11111111'),
      name,
      city,
      plan,
      currency,
      timezone,
      is_active: body.is_active ?? true,
      created_at: now,
      updated_at: now,
    }
    mockDb.schools.push(created)
    if (body.admin) {
      mockDb.users.push({
        id: nextMockUuid('10000000'),
        email: body.admin.email.trim().toLowerCase(),
        first_name: body.admin.first_name,
        last_name: body.admin.last_name,
        role: 'SCHOOL_ADMIN',
        password: `unusable-${Date.now()}-${Math.random()}`,
        schoolId: created.id,
        isActive: true,
        dateJoined: now,
        assignedClassroomIds: [],
      })
    }
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch('/api/schools/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const school = mockDb.schools.find((s) => s.id === params.id)
    if (!school) {
      return HttpResponse.json({ detail: 'École introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as {
      name?: string
      city?: string
      plan?: SchoolPlan
      currency?: string
      timezone?: string
      is_active?: boolean
    }

    const nextName = (body.name ?? school.name).trim()
    const nextCity = (body.city ?? school.city).trim()
    const nextPlan = body.plan ?? school.plan
    const nextCurrency = (body.currency ?? school.currency).trim().toUpperCase()
    const nextTimezone = (body.timezone ?? school.timezone).trim()

    const fieldErrors: Record<string, string[]> = {}
    if (!nextName) fieldErrors.name = ['Le nom de l’école est obligatoire.']
    if (!nextCity) fieldErrors.city = ['La ville est obligatoire.']
    if (!VALID_PLANS.includes(nextPlan)) fieldErrors.plan = ['Formule invalide.']
    if (!/^[A-Z]{3}$/.test(nextCurrency)) {
      fieldErrors.currency = ['Code devise sur 3 lettres attendu.']
    }
    if (!nextTimezone) fieldErrors.timezone = ['Le fuseau horaire est obligatoire.']
    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    if (
      mockDb.schools.some(
        (s) => s.id !== school.id && s.name.toLowerCase() === nextName.toLowerCase(),
      )
    ) {
      return HttpResponse.json(
        {
          detail: 'Une école avec ce nom existe déjà.',
          code: 'school_name_taken',
          name: ['Une école avec ce nom existe déjà.'],
        },
        { status: 409 },
      )
    }

    school.name = nextName
    school.city = nextCity
    school.plan = nextPlan
    school.currency = nextCurrency
    school.timezone = nextTimezone
    if (typeof body.is_active === 'boolean') {
      school.is_active = body.is_active
    }
    school.updated_at = new Date().toISOString()

    return HttpResponse.json(school)
  }),

  http.post('/api/schools/:id/activate/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const school = mockDb.schools.find((s) => s.id === params.id)
    if (!school) {
      return HttpResponse.json({ detail: 'École introuvable.' }, { status: 404 })
    }
    school.is_active = true
    school.updated_at = new Date().toISOString()
    return HttpResponse.json(school)
  }),

  http.post('/api/schools/:id/deactivate/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const school = mockDb.schools.find((s) => s.id === params.id)
    if (!school) {
      return HttpResponse.json({ detail: 'École introuvable.' }, { status: 404 })
    }
    school.is_active = false
    school.updated_at = new Date().toISOString()
    return HttpResponse.json(school)
  }),
]
