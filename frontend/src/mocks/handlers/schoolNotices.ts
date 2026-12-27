import { http, HttpResponse } from 'msw'
import type { SchoolNoticeDto, SchoolNoticeInput } from '../../api/types/schoolNotices'
import { getLocalDateInTimezone } from '../../utils/paymentStatus'
import { applySimulation, mockDb, nextMockUuid, userHasFeature } from '../db'
import { getTeacherAssignedClassroomIds, paginate, requireFeatureAccess } from '../helpers'
import type { MockSchoolNoticeRecord, MockUserRecord } from '../seed'
import { getGuardianChildStudentIds } from './payments'

const MAX_LENGTH = 300
const MAX_REASON_LENGTH = 200

const notFound = () => HttpResponse.json({ detail: 'Mot introuvable.' }, { status: 404 })
const isDirection = (user: MockUserRecord) => userHasFeature(user.role, 'communications', 'A')

/** Classe actuelle de chaque élève (année active). */
function currentClassrooms(schoolId: string): Map<string, string> {
  const activeYears = new Set(mockDb.years.filter((y) => y.is_active).map((y) => y.id))
  return new Map(
    mockDb.enrollments
      .filter((e) => e.school === schoolId && activeYears.has(e.academic_year))
      .map((e) => [e.student, e.classroom]),
  )
}

function countRecipients(notice: MockSchoolNoticeRecord): number {
  const classroomOf = currentClassrooms(notice.school)
  const guardians = new Set(
    mockDb.studentGuardians
      .filter((sg) => {
        if (sg.school !== notice.school) return false
        if (notice.student) return sg.student === notice.student
        const classroom = classroomOf.get(sg.student)
        return notice.classroom ? classroom === notice.classroom : classroom !== undefined
      })
      .map((sg) => sg.guardian),
  )
  return new Set(mockDb.guardians.filter((g) => guardians.has(g.id) && g.user).map((g) => g.user))
    .size
}

function serialize(notice: MockSchoolNoticeRecord, viewer: MockUserRecord): SchoolNoticeDto {
  const { timezone } = mockDb.schools.find((s) => s.id === notice.school)!
  const student = mockDb.students.find((s) => s.id === notice.student)
  const author = mockDb.users.find((u) => u.id === notice.author)
  const isParent = viewer.role === 'PARENT'
  return {
    id: notice.id,
    message: notice.message,
    classroom: notice.classroom,
    classroom_name: mockDb.classrooms.find((c) => c.id === notice.classroom)?.name ?? null,
    student: notice.student,
    student_name: student ? `${student.first_name} ${student.last_name}` : null,
    visible_until: notice.visible_until,
    is_expired:
      notice.visible_until !== null && notice.visible_until < getLocalDateInTimezone(timezone),
    status: notice.status,
    author_name: author?.role === 'TEACHER' || author?.role === 'PARENT' ? `${author.first_name} ${author.last_name}` : null,
    rejection_reason: isParent ? null : notice.rejection_reason,
    recipients_count: isParent ? null : countRecipients(notice),
    created_at: notice.created_at,
    updated_at: notice.updated_at,
    published_at: notice.published_at,
  }
}

function validate(input: SchoolNoticeInput, user: MockUserRecord, schoolId: string) {
  const errors: Record<string, string[]> = {}
  const message = (input.message ?? '').trim()
  if (!message) errors.message = ['Écrivez le message.']
  else if (message.length > MAX_LENGTH) errors.message = [`${MAX_LENGTH} caractères au maximum.`]

  const allowed = isDirection(user) ? null : getTeacherAssignedClassroomIds(user, schoolId)
  if (!input.classroom) {
    if (allowed) errors.classroom = ['Choisissez une de vos classes.']
    else if (input.student) errors.classroom = ['Choisissez la classe de l’élève.']
  } else if (
    !mockDb.classrooms.some((c) => c.id === input.classroom && c.school === schoolId) ||
    (allowed && !allowed.includes(input.classroom))
  ) {
    errors.classroom = ['Classe introuvable.']
  } else if (input.student && currentClassrooms(schoolId).get(input.student) !== input.classroom) {
    errors.student = ['Cet élève n’est pas dans cette classe.']
  }
  if (input.visible_until && !/^\d{4}-\d{2}-\d{2}$/.test(input.visible_until)) {
    errors.visible_until = ['Date invalide.']
  }
  return Object.keys(errors).length > 0 ? HttpResponse.json(errors, { status: 400 }) : null
}

/** Mot modifiable par ce compte ; un enseignant ne touche plus à un mot publié. */
function findEditable(id: unknown, user: MockUserRecord, schoolId: string) {
  const notice = mockDb.schoolNotices.find((n) => n.id === id && n.school === schoolId)
  if (!notice || (!isDirection(user) && notice.author !== user.id)) return { error: notFound() }
  if (!isDirection(user) && notice.status === 'PUBLISHED') {
    return {
      error: HttpResponse.json(
        { detail: 'Ce mot est publié : seule la direction peut le changer.' },
        { status: 409 },
      ),
    }
  }
  return { notice }
}

/** Mot à valider ou à refuser, tel que la direction vient de le lire. */
function findForReview(id: unknown, schoolId: string, updatedAt: string | undefined) {
  const notice = mockDb.schoolNotices.find((n) => n.id === id && n.school === schoolId)
  if (!notice) return { error: notFound() }
  if (notice.status === 'PUBLISHED' || notice.updated_at !== updatedAt) {
    const code = notice.status === 'PUBLISHED' ? 'notice_already_published' : 'notice_changed'
    return {
      error: HttpResponse.json(
        { code, detail: 'Ce mot a changé entre-temps. Relisez-le avant de décider.' },
        { status: 409 },
      ),
    }
  }
  return { notice }
}

/** Toujours différent de la valeur précédente, même dans la même milliseconde. */
function touch(notice: MockSchoolNoticeRecord) {
  const next = Math.max(Date.now(), Date.parse(notice.updated_at) + 1)
  notice.updated_at = new Date(next).toISOString()
}

export const schoolNoticesHandlers = [
  http.get('/api/school-notices/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'communications', 'L')
    if ('error' in auth) return auth.error
    const { user, schoolId } = auth

    let notices = mockDb.schoolNotices
      .filter((n) => n.school === schoolId)
      .map((n) => serialize(n, user))
    if (user.role === 'PARENT') {
      // Seulement les mots validés, en cours, et qui concernent un de ses enfants
      const children = getGuardianChildStudentIds(user, schoolId)
      const classroomOf = currentClassrooms(schoolId)
      const classrooms = new Set([...children].map((child) => classroomOf.get(child)))
      notices = notices.filter(
        (n) =>
          n.status === 'PUBLISHED' &&
          !n.is_expired &&
          (n.student
            ? children.has(n.student)
            : n.classroom === null || classrooms.has(n.classroom)),
      )
    } else if (!isDirection(user)) {
      const own = new Set(mockDb.schoolNotices.filter((n) => n.author === user.id).map((n) => n.id))
      notices = notices.filter((n) => own.has(n.id))
    }
    const date = (n: SchoolNoticeDto) => n.published_at ?? n.created_at
    notices.sort((a, b) => date(b).localeCompare(date(a)))
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    if (status) notices = notices.filter((n) => n.status === status)
    return HttpResponse.json(paginate(notices, url))
  }),

  http.post('/api/school-notices/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'communications', 'E')
    if ('error' in auth) return auth.error
    const input = (await request.json()) as SchoolNoticeInput
    const invalid = validate(input, auth.user, auth.schoolId)
    if (invalid) return invalid
    const now = new Date().toISOString()
    // Le statut vient du rôle, jamais de la requête
    const published = isDirection(auth.user)
    const notice: MockSchoolNoticeRecord = {
      id: nextMockUuid('b4000000'),
      school: auth.schoolId,
      author: auth.user.id,
      message: input.message.trim(),
      classroom: input.classroom || null,
      student: input.student || null,
      visible_until: input.visible_until || null,
      status: published ? 'PUBLISHED' : 'PENDING',
      rejection_reason: null,
      created_at: now,
      updated_at: now,
      published_at: published ? now : null,
    }
    mockDb.schoolNotices.push(notice)
    return HttpResponse.json(serialize(notice, auth.user), { status: 201 })
  }),

  http.patch('/api/school-notices/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'communications', 'E')
    if ('error' in auth) return auth.error
    const found = findEditable(params.id, auth.user, auth.schoolId)
    if (found.error) return found.error
    const { notice } = found
    const input = {
      message: notice.message,
      classroom: notice.classroom,
      student: notice.student,
      visible_until: notice.visible_until,
      ...((await request.json()) as Partial<SchoolNoticeInput>),
    }
    const invalid = validate(input, auth.user, auth.schoolId)
    if (invalid) return invalid
    notice.message = input.message.trim()
    notice.classroom = input.classroom || null
    notice.student = input.student || null
    notice.visible_until = input.visible_until || null
    if (!isDirection(auth.user)) {
      // Un mot refusé puis corrigé repasse par la validation
      notice.status = 'PENDING'
      notice.rejection_reason = null
    }
    touch(notice)
    return HttpResponse.json(serialize(notice, auth.user))
  }),

  http.post('/api/school-notices/:id/publish/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'communications', 'A')
    if ('error' in auth) return auth.error
    const { updated_at } = (await request.json()) as { updated_at?: string }
    const found = findForReview(params.id, auth.schoolId, updated_at)
    if (found.error) return found.error
    const { notice } = found
    if (serialize(notice, auth.user).is_expired) {
      return HttpResponse.json(
        { detail: 'Le dernier jour d’affichage est passé. Changez la date avant de publier.' },
        { status: 400 },
      )
    }
    notice.status = 'PUBLISHED'
    notice.rejection_reason = null
    notice.published_at = new Date().toISOString()
    touch(notice)
    return HttpResponse.json(serialize(notice, auth.user))
  }),

  http.post('/api/school-notices/:id/reject/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'communications', 'A')
    if ('error' in auth) return auth.error
    const body = (await request.json()) as { updated_at?: string; reason?: string }
    const reason = (body.reason ?? '').trim()
    if (!reason || reason.length > MAX_REASON_LENGTH) {
      return HttpResponse.json(
        { reason: [`Indiquez un motif de ${MAX_REASON_LENGTH} caractères au maximum.`] },
        { status: 400 },
      )
    }
    const found = findForReview(params.id, auth.schoolId, body.updated_at)
    if (found.error) return found.error
    const { notice } = found
    notice.status = 'REJECTED'
    notice.rejection_reason = reason
    touch(notice)
    return HttpResponse.json(serialize(notice, auth.user))
  }),

  http.delete('/api/school-notices/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'communications', 'E')
    if ('error' in auth) return auth.error
    const found = findEditable(params.id, auth.user, auth.schoolId)
    if (found.error) return found.error
    mockDb.schoolNotices.splice(mockDb.schoolNotices.indexOf(found.notice), 1)
    return new HttpResponse(null, { status: 204 })
  }),
]
