import { http, HttpResponse } from 'msw'
import type { SupportSide } from '../../api/resources/support'
import type { SupportRequestDto, SupportThreadDto } from '../../api/types/support'
import { applySimulation, mockDb, nextMockUuid } from '../db'
import { requireFeatureAccess } from '../helpers'
import { getMockSchoolSettings } from '../schoolSettings'
import type { MockSupportRecord, MockUserRecord } from '../seed'
import { requireParentUser, schoolName } from './parent/helpers'
import { getGuardianChildStudentIds } from './payments'

const PAGE_SIZE = 20
const fullName = (p?: { first_name: string; last_name: string }) =>
  p ? `${p.first_name} ${p.last_name}`.trim() : ''
const badRequest = (field: string, message: string) =>
  HttpResponse.json({ [field]: [message] }, { status: 400 })

function serialize(record: MockSupportRecord, side: SupportSide): SupportRequestDto {
  const parent = mockDb.users.find((u) => u.id === record.parent_user)
  const student = mockDb.students.find((s) => s.id === record.student)
  return {
    id: record.id,
    student: record.student,
    student_name: student ? fullName(student) : null,
    subject: record.subject,
    status: record.status,
    parent_satisfied_at: record.parent_satisfied_at,
    school_satisfied_at: record.school_satisfied_at,
    last_message: record.messages.at(-1)!.body.slice(0, 160),
    created_at: record.created_at,
    updated_at: record.updated_at,
    ...(side === 'parent' && { school: record.school, school_name: schoolName(record.school) }),
    ...(side === 'school' && {
      parent: record.parent_user,
      parent_name: fullName(parent),
      parent_phone: parent?.phone ?? '',
    }),
  }
}

function serializeThread(record: MockSupportRecord, side: SupportSide): SupportThreadDto {
  return {
    ...serialize(record, side),
    messages: record.messages.map(({ author, ...message }) => ({
      ...message,
      // Le parent voit « l'école », jamais le nom de la personne qui répond
      ...(side === 'school' && {
        author_name: fullName(mockDb.users.find((u) => u.id === author)),
      }),
    })),
  }
}

function authorize(request: Request, side: SupportSide) {
  if (side === 'parent') return requireParentUser(request)
  const auth = requireFeatureAccess(request, 'communications', 'A')
  return 'error' in auth ? auth : { user: auth.user, schoolIds: [auth.schoolId] }
}

function visible(side: SupportSide, user: MockUserRecord, schoolIds: string[]): MockSupportRecord[] {
  return mockDb.supportRequests.filter(
    (r) => schoolIds.includes(r.school) && (side === 'school' || r.parent_user === user.id),
  )
}

/** Donne la main à l'autre partie, ou clôt l'échange si les deux sont d'accord. */
function passTurn(record: MockSupportRecord, side: SupportSide, now: string) {
  if (record.parent_satisfied_at && record.school_satisfied_at) record.status = 'RESOLVED'
  else record.status = side === 'school' ? 'WAITING_PARENT' : 'WAITING_SCHOOL'
  record.updated_at = now
}

function notifyParent(record: MockSupportRecord, title: string, message: string, now: string) {
  mockDb.parentNotifications.push({
    id: nextMockUuid('b3000000'),
    school: record.school,
    parent_user: record.parent_user,
    student_id: record.student,
    title,
    message,
    category: 'GENERAL',
    link: `/parent/support?request=${record.id}`,
    is_read: false,
    created_at: now,
  })
}

const messagesDisabled = (schoolId: string) =>
  getMockSchoolSettings(schoolId).parents_can_write
    ? null
    : HttpResponse.json(
        {
          detail: 'L’école ne reçoit pas de messages dans l’application.',
          code: 'parent_messages_disabled',
        },
        { status: 403 },
      )

function handlersFor(side: SupportSide, base: string) {
  const open = async (request: Request, id: unknown) => {
    const sim = await applySimulation()
    if (sim) return { error: sim }
    const auth = authorize(request, side)
    if ('error' in auth) return { error: auth.error }
    const record = visible(side, auth.user, auth.schoolIds).find((r) => r.id === id)
    if (!record) {
      return { error: HttpResponse.json({ detail: 'Demande introuvable.' }, { status: 404 }) }
    }
    return { record, user: auth.user }
  }
  const alreadyResolved = (record: MockSupportRecord) =>
    record.status === 'RESOLVED'
      ? HttpResponse.json(
          {
            detail: 'Cette demande est réglée. Écrivez une nouvelle demande pour continuer.',
            code: 'support_request_resolved',
          },
          { status: 409 },
        )
      : null

  return [
    http.get(base, async ({ request }) => {
      const sim = await applySimulation()
      if (sim) return sim
      const auth = authorize(request, side)
      if ('error' in auth) return auth.error
      const params = new URL(request.url).searchParams
      const status = side === 'school' ? params.get('status') : null
      const search = side === 'school' ? (params.get('search') ?? '').toLowerCase() : ''
      const page = Number(params.get('page') ?? 1)
      const rows = visible(side, auth.user, auth.schoolIds)
        .map((r) => serialize(r, side))
        .filter((r) => !status || r.status === status)
        .filter((r) => `${r.subject} ${r.parent_name ?? ''}`.toLowerCase().includes(search))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      return HttpResponse.json({
        count: rows.length,
        next: rows.length > page * PAGE_SIZE ? `?page=${page + 1}` : null,
        previous: page > 1 ? `?page=${page - 1}` : null,
        results: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      })
    }),

    http.get(`${base}:id/`, async ({ request, params }) => {
      const found = await open(request, params.id)
      return found.error ?? HttpResponse.json(serializeThread(found.record, side))
    }),

    http.post(`${base}:id/messages/`, async ({ request, params }) => {
      const found = await open(request, params.id)
      if (found.error) return found.error
      const { record, user } = found
      const input = (await request.json()) as { body?: string; resolved?: boolean }
      const body = (input.body ?? '').trim()
      if (!body || body.length > 2000) {
        return badRequest('body', 'Écrivez un message de 2 000 caractères au maximum.')
      }
      const refused =
        alreadyResolved(record) ?? (side === 'parent' ? messagesDisabled(record.school) : null)
      if (refused) return refused
      const now = new Date().toISOString()
      record.messages.push({
        id: nextMockUuid('b5000000'),
        author: user.id,
        from_school: side === 'school',
        body,
        created_at: now,
      })
      // Un nouveau message retire l'accord de l'autre partie
      const agreed = input.resolved ? now : null
      record.school_satisfied_at = side === 'school' ? agreed : null
      record.parent_satisfied_at = side === 'parent' ? agreed : null
      passTurn(record, side, now)
      if (side === 'school') {
        notifyParent(record, 'Réponse de l’école', 'L’école a répondu à votre demande.', now)
      }
      return HttpResponse.json(serializeThread(record, side))
    }),

    http.post(`${base}:id/resolve/`, async ({ request, params }) => {
      const found = await open(request, params.id)
      if (found.error) return found.error
      const { record } = found
      const refused = alreadyResolved(record)
      if (refused) return refused
      const field = side === 'school' ? 'school_satisfied_at' : 'parent_satisfied_at'
      if (!record[field]) {
        const now = new Date().toISOString()
        record[field] = now
        passTurn(record, side, now)
        if (side === 'school' && !record.parent_satisfied_at) {
          notifyParent(
            record,
            'Votre demande est-elle réglée ?',
            'Pour l’école, votre demande est réglée. Dites-nous si c’est aussi le cas pour vous.',
            now,
          )
        }
      }
      return HttpResponse.json(serializeThread(record, side))
    }),
  ]
}

const createHandler = http.post('/api/parent/support-requests/', async ({ request }) => {
  const sim = await applySimulation()
  if (sim) return sim
  const auth = requireParentUser(request)
  if ('error' in auth) return auth.error
  const input = (await request.json()) as {
    school?: string
    student?: string | null
    subject?: string
    description?: string
  }
  const subject = (input.subject ?? '').trim()
  const body = (input.description ?? '').trim()
  if (subject.length < 3) {
    return badRequest('subject', "L'objet de la demande est obligatoire (3 caractères minimum).")
  }
  if (body.length < 5) {
    return badRequest('description', 'Décrivez votre demande (5 caractères minimum).')
  }
  const student = input.student || null
  const school = student
    ? auth.schoolIds.find((id) => getGuardianChildStudentIds(auth.user, id).has(student))
    : (input.school ?? (auth.schoolIds.length === 1 ? auth.schoolIds[0] : undefined))
  if (student && !school) {
    return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
  }
  if (!school || !auth.schoolIds.includes(school)) {
    return badRequest('school', 'Choisissez l’école à qui vous écrivez.')
  }
  const refused = messagesDisabled(school)
  if (refused) return refused
  const now = new Date().toISOString()
  const record: MockSupportRecord = {
    id: nextMockUuid('b2000000'),
    school,
    parent_user: auth.user.id,
    student,
    subject,
    status: 'WAITING_SCHOOL',
    parent_satisfied_at: null,
    school_satisfied_at: null,
    messages: [
      {
        id: nextMockUuid('b5000000'),
        author: auth.user.id,
        from_school: false,
        body,
        created_at: now,
      },
    ],
    created_at: now,
    updated_at: now,
  }
  mockDb.supportRequests.push(record)
  return HttpResponse.json(serializeThread(record, 'parent'), { status: 201 })
})

export const supportHandlers = [
  createHandler,
  ...handlersFor('parent', '/api/parent/support-requests/'),
  ...handlersFor('school', '/api/support-requests/'),
]
