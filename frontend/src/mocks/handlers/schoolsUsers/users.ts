import { http, HttpResponse } from 'msw'
import type { ManageableUserRole } from '../../../api/types/schoolsUsers'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import {
  requireFeatureAccess,
  validateOrdering,
  applySort,
  paginate,
  isValidEmail,
  isValidPhone,
  invalidateUserRefreshTokens,
} from '../../helpers'
import { isStaffRole } from '../../../features/spaces/posts'
import type { MockUserRecord } from '../../seed'
import { SUPER_ADMIN_CREATABLE, SCHOOL_ADMIN_CREATABLE } from './helpers'
import {
  requestStaffPost,
  rolesIn,
  schoolMembers,
  serializeSchoolUser,
  serializeStaffRequest,
  setMemberActive,
} from './members'

export const userHandlers = [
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

    let items = [
      ...schoolMembers(auth.schoolId).map((u) => serializeSchoolUser(u, auth.schoolId)),
      ...mockDb.staffRequests.filter((r) => r.school === auth.schoolId).map(serializeStaffRequest),
    ]

    const roleFilter = url.searchParams.get('role')
    if (roleFilter) {
      items = items.filter((u) => u.roles?.some((role) => role === roleFilter))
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

    const existing = mockDb.users.find((u) => u.email.toLowerCase() === email)
    // Un poste s'ajoute au compte de la personne ; l'enseignant et le parent passent par leur fiche
    const canPropose =
      existing !== undefined &&
      existing.role !== 'SUPER_ADMIN' &&
      isStaffRole(role) &&
      !rolesIn(existing, auth.schoolId).includes(role) &&
      !mockDb.staffRequests.some(
        (r) => r.user === existing.id && r.school === auth.schoolId && r.role === role,
      )

    const fieldErrors: Record<string, string[]> = {}
    if (!email || !isValidEmail(email)) {
      fieldErrors.email = ['Saisissez une adresse e-mail valide.']
    } else if (existing && !canPropose) {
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

    if (existing && isStaffRole(role)) {
      const request = requestStaffPost({
        user: existing.id,
        school: auth.schoolId,
        role,
        first_name: firstName,
        last_name: lastName,
        phone: phone || undefined,
      })
      return HttpResponse.json(
        { ...serializeStaffRequest(request), invitation_sent: true },
        { status: 201 },
      )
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
        ...serializeSchoolUser(created, auth.schoolId),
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

    const target = schoolMembers(auth.schoolId).find((u) => u.id === params.id)
    if (!target) {
      return HttpResponse.json({ detail: 'Utilisateur introuvable.' }, { status: 404 })
    }

    if (
      auth.user.role === 'SCHOOL_ADMIN' &&
      rolesIn(target, auth.schoolId).includes('SCHOOL_ADMIN') &&
      target.id !== auth.user.id
    ) {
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

    const roles = rolesIn(target, auth.schoolId)
    if (body.role && !roles.includes(body.role)) {
      const allowed =
        auth.user.role === 'SUPER_ADMIN' ? SUPER_ADMIN_CREATABLE : SCHOOL_ADMIN_CREATABLE
      if (!allowed.includes(body.role)) {
        return HttpResponse.json(
          { detail: "Vous n'avez pas la permission d'attribuer ce rôle." },
          { status: 403 },
        )
      }
      if (roles.length > 1 || target.schoolId !== auth.schoolId) {
        return HttpResponse.json(
          {
            detail: 'Cette personne a déjà plusieurs rôles : ajoutez le nouveau avec son adresse.',
            code: 'role_linked_to_profile',
          },
          { status: 409 },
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
      setMemberActive(target, auth.schoolId, body.is_active)
      if (!target.isActive) {
        invalidateUserRefreshTokens(target.id)
      }
    }

    return HttpResponse.json(serializeSchoolUser(target, auth.schoolId))
  }),
]
