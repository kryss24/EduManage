import { http, HttpResponse } from 'msw'
import { applySimulation, authenticateBearer, mockDb, teacherSchoolIds } from '../db'
import { getTeacherAssignedClassroomIds } from '../helpers'
import type { MockUserRecord } from '../seed'

/** Ne dépend pas de `X-School-Id` : l'école ouverte vient peut-être d'être retirée. */
function requireTeacher(request: Request): { user: MockUserRecord } | { error: Response } {
  const user = authenticateBearer(request)
  if (!user) {
    return {
      error: HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 }),
    }
  }
  if (user.role !== 'TEACHER') {
    return {
      error: HttpResponse.json({ detail: 'Accès réservé aux enseignants.' }, { status: 403 }),
    }
  }
  return { user }
}

/** Classes de l'enseignant pour l'année active de cette école. */
export function activeClassroomNames(user: MockUserRecord, id: string): string[] {
  const mine = new Set(getTeacherAssignedClassroomIds(user, id))
  const year = mockDb.years.find((y) => y.school === id && y.is_active)?.id
  return mockDb.classrooms
    .filter((c) => mine.has(c.id) && c.academic_year === year)
    .map((c) => c.name)
}

function serializeSchool(user: MockUserRecord, schoolId: string) {
  const { id, name, city, currency, timezone } = mockDb.schools.find((s) => s.id === schoolId)!
  return { id, name, city, currency, timezone, classrooms: activeClassroomNames(user, id) }
}

function answerHandler(action: 'accept' | 'refuse') {
  return http.post(`/api/teacher/school-requests/:id/${action}/`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    // Quel que soit l'espace ouvert : la demande est peut-être la première de cet espace
    const user = authenticateBearer(request)
    if (!user) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }

    const index = mockDb.teacherLinkRequests.findIndex(
      (r) => r.id === params.id && r.teacher_user === user.id,
    )
    const [answered] = index < 0 ? [] : mockDb.teacherLinkRequests.splice(index, 1)
    if (!answered) {
      return HttpResponse.json({ detail: 'Demande introuvable.' }, { status: 404 })
    }
    if (action === 'accept') {
      mockDb.teachers.find((t) => t.id === answered.teacher)!.user = user.id
    }
    return HttpResponse.json({ ok: true })
  })
}

export const teacherSchoolHandlers = [
  http.get('/api/teacher/schools/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireTeacher(request)
    if ('error' in auth) return auth.error

    return HttpResponse.json({
      results: teacherSchoolIds(auth.user).map((id) => serializeSchool(auth.user, id)),
      requests: mockDb.teacherLinkRequests
        .filter((r) => r.teacher_user === auth.user.id)
        .map((r) => {
          const school = mockDb.teachers.find((t) => t.id === r.teacher)!.school
          return {
            id: r.id,
            school_name: mockDb.schools.find((s) => s.id === school)!.name,
            created_at: r.created_at,
          }
        }),
    })
  }),
  answerHandler('accept'),
  answerHandler('refuse'),
]
