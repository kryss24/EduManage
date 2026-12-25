import { http, HttpResponse } from 'msw'
import { applySimulation, mockDb } from '../../db'
import { isValidPhone } from '../../helpers'
import { getGuardianChildStudentIds } from '../payments'
import { requireParentUser } from './helpers'

export const parentMessageHandlers = [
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
        link: n.link ?? '',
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
