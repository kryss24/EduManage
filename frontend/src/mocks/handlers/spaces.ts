import { http, HttpResponse } from 'msw'
import { applySimulation, authenticateBearer, mockDb, teacherSchoolIds } from '../db'
import { inSpace, spaceRequests, spacesOf } from '../spaces'
import { buildParentChildrenList, schoolName } from './parent/helpers'

/** Ne dépend ni de `X-Space` ni de `X-School-Id` : sert à choisir l'espace. */
export const spaceHandlers = [
  http.get('/api/spaces/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const user = authenticateBearer(request)
    if (!user) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }
    const spaces = spacesOf(user.id)
    if (spaces.length === 0) {
      return HttpResponse.json(
        { detail: 'Accès réservé aux parents et aux enseignants.' },
        { status: 403 },
      )
    }
    return HttpResponse.json({
      parent: spaces.includes('PARENT')
        ? {
            children: buildParentChildrenList(inSpace(user, 'PARENT')).map(
              ({ student_id, first_name, classroom_name }) => ({
                student_id,
                first_name,
                classroom_name,
              }),
            ),
            unread_count: mockDb.parentNotifications.filter(
              (n) => n.parent_user === user.id && !n.is_read,
            ).length,
          }
        : null,
      teacher: spaces.includes('TEACHER')
        ? { schools: teacherSchoolIds(inSpace(user, 'TEACHER')).map(schoolName) }
        : null,
      requests: spaceRequests(user.id).map(({ school, ...request }) => ({
        ...request,
        school_name: schoolName(school),
      })),
    })
  }),
]
