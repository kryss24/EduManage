import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb } from '../../db'
import { invalidateUserRefreshTokens, requireFeatureAccess } from '../../helpers'
import { lastAdminError, roleActionHandlers } from './roleActions'
import {
  isLastAdmin,
  rolesIn,
  schoolMembers,
  serializeSchoolUser,
  serializeStaffRequest,
  setRolesActive,
} from './members'

/** Activer, désactiver, renvoyer un lien. */
export const accountActionHandlers = [
  ...roleActionHandlers,

  http.post('/api/users/:id/deactivate/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const proposed = mockDb.staffRequests.findIndex(
      (r) => r.id === params.id && r.school === auth.schoolId,
    )
    if (proposed >= 0) {
      const [withdrawn] = mockDb.staffRequests.splice(proposed, 1)
      return HttpResponse.json({ ...serializeStaffRequest(withdrawn!), is_active: false })
    }

    const target = schoolMembers(auth.schoolId).find((u) => u.id === params.id)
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
    if (
      auth.user.role === 'SCHOOL_ADMIN' &&
      rolesIn(target, auth.schoolId).includes('SCHOOL_ADMIN')
    ) {
      return HttpResponse.json(
        { detail: "Vous n'avez pas la permission de désactiver un administrateur." },
        { status: 403 },
      )
    }

    if (isLastAdmin(target, auth.schoolId)) return lastAdminError()

    setRolesActive(target, auth.schoolId, false)
    invalidateUserRefreshTokens(target.id)
    return HttpResponse.json(serializeSchoolUser(target, auth.schoolId))
  }),

  http.post('/api/users/:id/activate/', async ({ request, params }) => {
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
      rolesIn(target, auth.schoolId).includes('SCHOOL_ADMIN')
    ) {
      return HttpResponse.json(
        { detail: "Vous n'avez pas la permission de modifier un administrateur." },
        { status: 403 },
      )
    }

    setRolesActive(target, auth.schoolId, true)
    return HttpResponse.json(serializeSchoolUser(target, auth.schoolId))
  }),

  http.post('/api/users/:id/reset-password/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const target = schoolMembers(auth.schoolId).find((u) => u.id === params.id)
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
