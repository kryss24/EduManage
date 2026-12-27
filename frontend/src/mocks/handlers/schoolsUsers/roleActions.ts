import { http, HttpResponse } from 'msw'
import { applySimulation } from '../../db'
import { invalidateUserRefreshTokens, requireFeatureAccess } from '../../helpers'
import { isLastAdmin, rolesIn, schoolMembers, serializeSchoolUser, setRolesActive } from './members'

export const lastAdminError = () =>
  HttpResponse.json(
    {
      detail: 'L’école doit garder au moins un administrateur actif.',
      code: 'last_school_admin',
    },
    { status: 409 },
  )

/** Couper ou rouvrir un seul rôle : les autres accès de la personne ne changent pas. */
export const roleActionHandlers = (['activate', 'deactivate'] as const).map((action) =>
  http.post(`/api/users/:id/roles/:role/${action}/`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'school_settings', 'A')
    if ('error' in auth) return auth.error

    const target = schoolMembers(auth.schoolId).find((u) => u.id === params.id)
    const role = target && rolesIn(target, auth.schoolId).find((r) => r === params.role)
    if (!target || !role) {
      return HttpResponse.json({ detail: 'Accès introuvable.' }, { status: 404 })
    }
    if (role === 'SCHOOL_ADMIN' && auth.user.role !== 'SUPER_ADMIN') {
      return HttpResponse.json(
        { detail: "Vous n'avez pas la permission de modifier un administrateur." },
        { status: 403 },
      )
    }
    if (action === 'deactivate' && role === 'SCHOOL_ADMIN' && isLastAdmin(target, auth.schoolId)) {
      return lastAdminError()
    }

    setRolesActive(target, auth.schoolId, action === 'activate', [role])
    // Tant qu'il lui reste un accès, la personne n'est pas déconnectée
    if (!target.isActive) invalidateUserRefreshTokens(target.id)
    return HttpResponse.json(serializeSchoolUser(target, auth.schoolId))
  }),
)
