import { http, HttpResponse } from 'msw'
import type { PostSummaryDto } from '../../api/types/spaces'
import type { Post } from '../../types/auth'
import { applySimulation, authenticateBearer, mockDb } from '../db'
import type { MockUserRecord } from '../seed'
import { inSpace, postsOf, spaceRequests, spacesOf } from '../spaces'
import { getTeacherRecordIdsForUser, resolveCurrentSequenceForSchool } from './grades/helpers'
import { buildParentChildrenList, schoolName } from './parent/helpers'
import { activeClassroomNames } from './teacherSchools'

const unauthenticated = () =>
  HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })

/** Notes manquantes de la séquence en cours, dans les matières de l'enseignant. */
function gradesToEnter(user: MockUserRecord, school: string): number {
  const sequence = resolveCurrentSequenceForSchool(school)
  if (!sequence) return 0
  const mine = getTeacherRecordIdsForUser(user, school)
  return mockDb.subjects
    .filter((s) => mine.includes(s.teacher))
    .filter((s) => !mockDb.lockedSubjectSequences.has(`${s.id}:${sequence.id}`))
    .reduce((sum, subject) => {
      const students = mockDb.enrollments.filter((e) => e.classroom === subject.classroom).length
      const entered = mockDb.grades.filter(
        (g) => g.subject === subject.id && g.sequence === sequence.id,
      ).length
      return sum + Math.max(0, students - entered)
    }, 0)
}

function summarizePost(user: MockUserRecord, post: Post): PostSummaryDto {
  const teaches = post.role === 'TEACHER'
  return {
    ...post,
    classrooms: teaches ? activeClassroomNames(user, post.school.id) : [],
    grades_to_enter: teaches ? gradesToEnter(user, post.school.id) : 0,
  }
}

function answerHandler(action: 'accept' | 'refuse') {
  return http.post(`/api/post-requests/:id/${action}/`, async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const user = authenticateBearer(request)
    if (!user) return unauthenticated()

    const index = mockDb.staffRequests.findIndex((r) => r.id === params.id && r.user === user.id)
    const [answered] = index < 0 ? [] : mockDb.staffRequests.splice(index, 1)
    if (!answered) return HttpResponse.json({ detail: 'Demande introuvable.' }, { status: 404 })
    if (action === 'accept') {
      const { school, role } = answered
      mockDb.staffAccesses.push({ user: user.id, school, role })
    }
    return HttpResponse.json({ ok: true })
  })
}

/** Ne dépend ni de `X-Space` ni de `X-School-Id` : sert à choisir le poste. */
export const spaceHandlers = [
  http.get('/api/spaces/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const user = authenticateBearer(request)
    if (!user) return unauthenticated()
    const spaces = spacesOf(user.id)
    if (spaces.length === 0) {
      return HttpResponse.json(
        { detail: 'Le super administrateur garde un compte à part.' },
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
      posts: postsOf(user.id).map((post) => summarizePost(user, post)),
      requests: spaceRequests(user.id).map(({ school, ...request }) => ({
        ...request,
        school_name: schoolName(school),
      })),
    })
  }),
  answerHandler('accept'),
  answerHandler('refuse'),
]
