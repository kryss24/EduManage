import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb } from '../../db'
import { requireParentUser, schoolName } from './helpers'

function answerHandler(action: 'accept' | 'refuse') {
  return http.post(`/api/parent/school-requests/:id/${action}/`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const index = mockDb.parentLinkRequests.findIndex(
      (r) => r.id === params.id && r.parent_user === auth.user.id,
    )
    const [answered] = index < 0 ? [] : mockDb.parentLinkRequests.splice(index, 1)
    if (!answered) {
      return HttpResponse.json({ detail: 'Demande introuvable.' }, { status: 404 })
    }
    if (action === 'accept') {
      mockDb.guardians.find((g) => g.id === answered.guardian)!.user = auth.user.id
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
        const students = mockDb.studentGuardians
          .filter((sg) => sg.guardian === guardian.id)
          .map((sg) => mockDb.students.find((s) => s.id === sg.student)!)
        return {
          id: r.id,
          school_name: schoolName(guardian.school),
          // Avant l'accord, le nom complet de l'élève n'est pas révélé
          student_names: students.map((s) => `${s.first_name} ${s.last_name.charAt(0)}.`),
          created_at: r.created_at,
        }
      })
    return HttpResponse.json({
      results: auth.schoolIds.map((id) => ({ id, name: schoolName(id) })),
      requests,
    })
  }),
  answerHandler('accept'),
  answerHandler('refuse'),
]
