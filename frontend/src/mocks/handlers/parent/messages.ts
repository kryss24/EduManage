import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { isValidPhone } from '../../helpers'
import { getMockSchoolSettings } from '../../schoolSettings'
import { getGuardianChildStudentIds } from '../payments'
import { requireParentUser } from './helpers'

export const parentMessageHandlers = [
  http.get('/api/parent/support-messages/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const results = mockDb.parentSupportMessages
      .filter((m) => m.school === auth.schoolId && m.parent_user === auth.user.id)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((m) => {
        const st = m.student ? mockDb.students.find((s) => s.id === m.student) : undefined
        return {
          id: m.id,
          student: m.student,
          student_name: st ? `${st.first_name} ${st.last_name}`.trim() : null,
          subject: m.subject,
          description: m.description,
          status: m.status,
          school_reply: m.school_reply,
          created_at: m.created_at,
          updated_at: m.updated_at,
        }
      })

    return HttpResponse.json({ results })
  }),

  http.post('/api/parent/support-messages/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    if (!getMockSchoolSettings(auth.schoolId).parents_can_write) {
      return HttpResponse.json(
        { detail: 'L’école ne reçoit pas de messages dans l’application.' },
        { status: 403 },
      )
    }

    const body = (await request.json()) as {
      student?: string | null
      subject?: string
      description?: string
    }
    const subject = (body.subject ?? '').trim()
    const description = (body.description ?? '').trim()
    const studentId = body.student || null

    if (subject.length < 3) {
      return HttpResponse.json(
        { subject: ["L'objet de la demande est obligatoire (3 caractères minimum)."] },
        { status: 400 },
      )
    }
    if (description.length < 5) {
      return HttpResponse.json(
        { description: ['Décrivez votre demande (5 caractères minimum).'] },
        { status: 400 },
      )
    }

    if (studentId) {
      const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
      if (!children.has(studentId)) {
        return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
      }
    }

    const nowIso = new Date().toISOString()
    const created = {
      id: nextMockUuid('b2000000'),
      school: auth.schoolId,
      parent_user: auth.user.id,
      student: studentId,
      subject,
      description,
      status: 'OPEN' as const,
      school_reply: null,
      created_at: nowIso,
      updated_at: nowIso,
    }
    mockDb.parentSupportMessages.push(created)
    const st = studentId ? mockDb.students.find((s) => s.id === studentId) : undefined

    return HttpResponse.json(
      {
        id: created.id,
        student: created.student,
        student_name: st ? `${st.first_name} ${st.last_name}`.trim() : null,
        subject: created.subject,
        description: created.description,
        status: created.status,
        school_reply: created.school_reply,
        created_at: created.created_at,
        updated_at: created.updated_at,
      },
      { status: 201 },
    )
  }),

  http.get('/api/parent/notifications/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const results = mockDb.parentNotifications
      .filter((n) => n.school === auth.schoolId && n.parent_user === auth.user.id)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        category: n.category,
        is_read: n.is_read,
        student_id: n.student_id,
        created_at: n.created_at,
      }))

    return HttpResponse.json({
      unread_count: results.filter((n) => !n.is_read).length,
      results,
    })
  }),

  http.post('/api/parent/notifications/read-all/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    mockDb.parentNotifications
      .filter((n) => n.school === auth.schoolId && n.parent_user === auth.user.id)
      .forEach((n) => {
        n.is_read = true
      })

    return HttpResponse.json({ ok: true })
  }),

  http.post('/api/parent/notifications/:notificationId/read/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const item = mockDb.parentNotifications.find(
      (n) =>
        n.id === params.notificationId &&
        n.school === auth.schoolId &&
        n.parent_user === auth.user.id,
    )
    if (!item) {
      return HttpResponse.json({ detail: 'Notification introuvable.' }, { status: 404 })
    }
    item.is_read = true
    return HttpResponse.json({ ok: true })
  }),

  http.get('/api/parent/profile/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
    return HttpResponse.json({
      id: auth.user.id,
      first_name: auth.user.first_name,
      last_name: auth.user.last_name,
      email: auth.user.email,
      phone: auth.user.phone ?? '',
      children_count: children.size,
    })
  }),

  http.patch('/api/parent/profile/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const body = (await request.json()) as {
      first_name?: string
      last_name?: string
      phone?: string
    }
    const firstName = (body.first_name ?? '').trim()
    const lastName = (body.last_name ?? '').trim()
    const phone = (body.phone ?? '').trim()

    if (!firstName || !lastName) {
      return HttpResponse.json(
        { first_name: ['Le prénom et le nom sont obligatoires.'] },
        { status: 400 },
      )
    }
    if (phone && !isValidPhone(phone)) {
      return HttpResponse.json({ phone: ['Numéro de téléphone invalide.'] }, { status: 400 })
    }

    auth.user.first_name = firstName
    auth.user.last_name = lastName
    auth.user.phone = phone

    const guardian = mockDb.guardians.find(
      (g) => g.school === auth.schoolId && g.user === auth.user.id,
    )
    if (guardian) {
      guardian.first_name = firstName
      guardian.last_name = lastName
      guardian.phone = phone
    }

    const children = getGuardianChildStudentIds(auth.user, auth.schoolId)
    return HttpResponse.json({
      id: auth.user.id,
      first_name: auth.user.first_name,
      last_name: auth.user.last_name,
      email: auth.user.email,
      phone: auth.user.phone ?? '',
      children_count: children.size,
    })
  }),
]
