import { http, HttpResponse } from 'msw'
import type { ManageableUserRole, SchoolDto, SchoolPlan, SchoolUserDto } from '../../api/types/schoolsUsers'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import {
  applySort,
  invalidateUserRefreshTokens,
  isValidEmail,
  isValidPhone,
  paginate,
  requireFeatureAccess,
  validateOrdering,
} from '../helpers'
import type { MockUserRecord } from '../seed'

const VALID_PLANS: readonly SchoolPlan[] = ['STARTER', 'STANDARD', 'PREMIUM']
const SCHOOL_ADMIN_CREATABLE: readonly ManageableUserRole[] = ['TEACHER', 'PARENT', 'CASHIER']
const SUPER_ADMIN_CREATABLE: readonly ManageableUserRole[] = [
  'SCHOOL_ADMIN',
  'TEACHER',
  'PARENT',
  'CASHIER',
]

function serializeSchoolUser(user: MockUserRecord): SchoolUserDto {
  return {
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    phone: user.phone,
    role: user.role as ManageableUserRole,
    school: user.schoolId ?? '',
    is_active: user.isActive,
    date_joined: user.dateJoined,
  }
}

export const schoolsUsersHandlers = [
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

  // ---- Utilisateurs d'une école ----
  http.get('/api/users/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const url = new URL(request.url)
    const orderingOrErr = validateOrdering(url, [
      'last_name',
      'first_name',
      'role',
      'is_active',
      'date_joined',
    ])
    if (orderingOrErr instanceof Response) return orderingOrErr

    let items = mockDb.users
      .filter((u) => u.schoolId === auth.schoolId && u.role !== 'SUPER_ADMIN')
      .map(serializeSchoolUser)

    const roleFilter = url.searchParams.get('role')
    if (roleFilter) {
      items = items.filter((u) => u.role === roleFilter)
    }

    const isActiveParam = url.searchParams.get('is_active')
    if (isActiveParam === 'true' || isActiveParam === 'false') {
      items = items.filter((u) => u.is_active === (isActiveParam === 'true'))
    }

    const search = url.searchParams.get('search')?.trim().toLowerCase()
    if (search) {
      items = items.filter(
        (u) =>
          u.first_name.toLowerCase().includes(search) ||
          u.last_name.toLowerCase().includes(search) ||
          u.email.toLowerCase().includes(search),
      )
    }

    items = applySort(items, orderingOrErr ?? 'last_name', {
      last_name: (u) => u.last_name.toLowerCase(),
      first_name: (u) => u.first_name.toLowerCase(),
      role: (u) => u.role,
      is_active: (u) => (u.is_active ? 1 : 0),
      date_joined: (u) => u.date_joined,
    })

    return HttpResponse.json(paginate(items, url))
  }),

  http.post('/api/users/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      email?: string
      first_name?: string
      last_name?: string
      phone?: string
      role?: string
    }

    const email = (body.email ?? '').trim().toLowerCase()
    const firstName = (body.first_name ?? '').trim()
    const lastName = (body.last_name ?? '').trim()
    const phone = (body.phone ?? '').trim()
    const role = (body.role ?? '') as ManageableUserRole

    const allowedRoles =
      auth.user.role === 'SUPER_ADMIN' ? SUPER_ADMIN_CREATABLE : SCHOOL_ADMIN_CREATABLE

    if (!allowedRoles.includes(role)) {
      return HttpResponse.json(
        { detail: "Vous n'avez pas la permission de créer un compte avec ce rôle." },
        { status: 403 },
      )
    }

    const fieldErrors: Record<string, string[]> = {}
    if (!email || !isValidEmail(email)) {
      fieldErrors.email = ['Saisissez une adresse e-mail valide.']
    } else if (mockDb.users.some((u) => u.email.toLowerCase() === email)) {
      fieldErrors.email = ['Un compte avec cette adresse e-mail existe déjà.']
    }
    if (!firstName) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!lastName) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (phone && !isValidPhone(phone)) {
      fieldErrors.phone = [
        'Le numéro de téléphone doit contenir entre 8 et 15 chiffres (« + » optionnel).',
      ]
    }

    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    const now = new Date().toISOString()
    const created: MockUserRecord = {
      id: nextMockUuid('10000000'),
      email,
      first_name: firstName,
      last_name: lastName,
      phone: phone || undefined,
      role,
      password: `unusable-${Date.now()}-${Math.random()}`,
      schoolId: auth.schoolId,
      isActive: true,
      dateJoined: now,
      assignedClassroomIds: [],
    }
    mockDb.users.push(created)

    // Génère un jeton d'invitation en arrière-plan (jamais affiché à l'écran)
    mockDb.passwordResetTokens.set(`invite-${created.id}`, {
      userId: created.id,
      expiresAt: Date.now() + 48 * 60 * 60 * 1000,
    })

    return HttpResponse.json(
      {
        ...serializeSchoolUser(created),
        invitation_sent: true,
      },
      { status: 201 },
    )
  }),

  http.patch('/api/users/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const target = mockDb.users.find(
      (u) => u.id === params.id && u.schoolId === auth.schoolId && u.role !== 'SUPER_ADMIN',
    )
    if (!target) {
      return HttpResponse.json({ detail: 'Utilisateur introuvable.' }, { status: 404 })
    }

    if (auth.user.role === 'SCHOOL_ADMIN' && target.role === 'SCHOOL_ADMIN' && target.id !== auth.user.id) {
      return HttpResponse.json(
        { detail: "Vous n'avez pas la permission de modifier un autre administrateur." },
        { status: 403 },
      )
    }

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      phone?: string
      role?: ManageableUserRole
      is_active?: boolean
    }

    if (body.is_active === false && target.id === auth.user.id) {
      return HttpResponse.json(
        {
          detail: 'Vous ne pouvez pas désactiver votre propre compte.',
          code: 'cannot_deactivate_self',
        },
        { status: 409 },
      )
    }

    if (body.role && body.role !== target.role) {
      const allowed =
        auth.user.role === 'SUPER_ADMIN' ? SUPER_ADMIN_CREATABLE : SCHOOL_ADMIN_CREATABLE
      if (!allowed.includes(body.role)) {
        return HttpResponse.json(
          { detail: "Vous n'avez pas la permission d'attribuer ce rôle." },
          { status: 403 },
        )
      }
      target.role = body.role
    }

    const nextFirst = (body.first_name ?? target.first_name).trim()
    const nextLast = (body.last_name ?? target.last_name).trim()
    const nextPhone = (body.phone ?? target.phone ?? '').trim()

    const fieldErrors: Record<string, string[]> = {}
    if (!nextFirst) fieldErrors.first_name = ['Le prénom est obligatoire.']
    if (!nextLast) fieldErrors.last_name = ['Le nom est obligatoire.']
    if (nextPhone && !isValidPhone(nextPhone)) {
      fieldErrors.phone = ['Numéro de téléphone invalide.']
    }
    if (Object.keys(fieldErrors).length > 0) {
      return HttpResponse.json(fieldErrors, { status: 400 })
    }

    target.first_name = nextFirst
    target.last_name = nextLast
    target.phone = nextPhone || undefined
    if (typeof body.is_active === 'boolean') {
      target.isActive = body.is_active
      if (!target.isActive) {
        invalidateUserRefreshTokens(target.id)
      }
    }

    return HttpResponse.json(serializeSchoolUser(target))
  }),

  http.post('/api/users/:id/deactivate/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const target = mockDb.users.find(
      (u) => u.id === params.id && u.schoolId === auth.schoolId && u.role !== 'SUPER_ADMIN',
    )
    if (!target) {
      return HttpResponse.json({ detail: 'Utilisateur introuvable.' }, { status: 404 })
    }
    if (target.id === auth.user.id) {
      return HttpResponse.json(
        {
          detail: 'Vous ne pouvez pas désactiver votre propre compte.',
          code: 'cannot_deactivate_self',
        },
        { status: 409 },
      )
    }
    if (auth.user.role === 'SCHOOL_ADMIN' && target.role === 'SCHOOL_ADMIN') {
      return HttpResponse.json(
        { detail: "Vous n'avez pas la permission de désactiver un administrateur." },
        { status: 403 },
      )
    }

    target.isActive = false
    invalidateUserRefreshTokens(target.id)
    return HttpResponse.json(serializeSchoolUser(target))
  }),

  http.post('/api/users/:id/activate/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const target = mockDb.users.find(
      (u) => u.id === params.id && u.schoolId === auth.schoolId && u.role !== 'SUPER_ADMIN',
    )
    if (!target) {
      return HttpResponse.json({ detail: 'Utilisateur introuvable.' }, { status: 404 })
    }
    if (auth.user.role === 'SCHOOL_ADMIN' && target.role === 'SCHOOL_ADMIN') {
      return HttpResponse.json(
        { detail: "Vous n'avez pas la permission de modifier un administrateur." },
        { status: 403 },
      )
    }

    target.isActive = true
    return HttpResponse.json(serializeSchoolUser(target))
  }),

  http.post('/api/users/:id/reset-password/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const target = mockDb.users.find(
      (u) => u.id === params.id && u.schoolId === auth.schoolId && u.role !== 'SUPER_ADMIN',
    )
    if (!target) {
      return HttpResponse.json({ detail: 'Utilisateur introuvable.' }, { status: 404 })
    }

    mockDb.passwordResetTokens.set(`reset-${target.id}-${Date.now()}`, {
      userId: target.id,
      expiresAt: Date.now() + 60 * 60 * 1000,
    })

    return HttpResponse.json({
      detail: "Un lien de réinitialisation a été envoyé à l'adresse e-mail du compte.",
    })
  }),
]
