import { http, HttpResponse } from 'msw'
import { applySimulation, authenticateBearer, mockDb } from '../../db'
import { guardianStudentNames } from '../../spaces'
import { requireParentUser, schoolName } from './helpers'

function answerHandler(action: 'accept' | 'refuse') {
  return http.post(`/api/parent/school-requests/:id/${action}/`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    // Quel que soit l'espace ouvert : la demande est peut-être la première de cet espace
    const user = authenticateBearer(request)
    if (!user) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }

    const index = mockDb.parentLinkRequests.findIndex(
      (r) => r.id === params.id && r.parent_user === user.id,
    )
    const [answered] = index < 0 ? [] : mockDb.parentLinkRequests.splice(index, 1)
    if (!answered) {
      return HttpResponse.json({ detail: 'Demande introuvable.' }, { status: 404 })
    }
    if (action === 'accept') {
      mockDb.guardians.find((g) => g.id === answered.guardian)!.user = user.id
    }
    return HttpResponse.json({ ok: true })
  })
}

export const parentSchoolHandlers = [
  http.get('/api/parent/schools/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const requests = mockDb.parentLinkRequests
      .filter((r) => r.parent_user === auth.user.id)
      .map((r) => {
        const guardian = mockDb.guardians.find((g) => g.id === r.guardian)!
        return {
          id: r.id,
          school_name: schoolName(guardian.school),
          student_names: guardianStudentNames(guardian.id),
          created_at: r.created_at,
        }
      })
    return HttpResponse.json({
      results: auth.schoolIds.map((id) => ({
        id,
        name: schoolName(id),
        can_message: mockDb.schools.find((s) => s.id === id)?.plan !== 'STARTER',
      })),
      requests,
    })
  }),
  answerHandler('accept'),
  answerHandler('refuse'),
]
