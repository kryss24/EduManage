import { http, HttpResponse } from 'msw'
import { attendance } from '../../attendance'
import { applySimulation, mockDb } from '../../db'
import { isValidPhone } from '../../helpers'
import { accountOf } from '../../spaces'
import { buildParentChildrenList, requireParentUser, schoolName } from './helpers'

export const parentMessageHandlers = [
  http.get('/api/parent/notifications/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    // Les alertes d'absence de démonstration suivent la date du jour
    attendance()
    const mine = mockDb.parentNotifications.filter(
      (n) => auth.schoolIds.includes(n.school) && n.parent_user === auth.user.id,
    )
    const unread = mine.filter((n) => !n.is_read)
    const school = new URL(request.url).searchParams.get('school')
    const results = mine
      .filter((n) => !school || n.school === school)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((n) => ({
        id: n.id,
        school: n.school,
        school_name: schoolName(n.school),
        title: n.title,
        message: n.message,
        category: n.category,
        is_read: n.is_read,
        student_id: n.student_id,
        link: n.link ?? '',
        created_at: n.created_at,
      }))

    return HttpResponse.json({
      unread_count: unread.length,
      unread_by_school: Object.fromEntries(
        auth.schoolIds.map((id) => [id, unread.filter((n) => n.school === id).length]),
      ),
      results,
    })
  }),

  http.get('/api/parent/notifications/unread-count/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error
    attendance()
    const unread = mockDb.parentNotifications.filter(
      (n) => auth.schoolIds.includes(n.school) && n.parent_user === auth.user.id && !n.is_read,
    )
    return HttpResponse.json({ unread_count: unread.length })
  }),

  http.post('/api/parent/notifications/read-all/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error

    const { school } = (await request.json()) as { school?: string }
    mockDb.parentNotifications
      .filter((n) => n.parent_user === auth.user.id && (!school || n.school === school))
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
        auth.schoolIds.includes(n.school) &&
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

    return HttpResponse.json({
      id: auth.user.id,
      first_name: auth.user.first_name,
      last_name: auth.user.last_name,
      email: auth.user.email,
      phone: auth.user.phone ?? '',
      children_count: buildParentChildrenList(auth.user).length,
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

    const account = accountOf(auth.user)
    account.first_name = firstName
    account.last_name = lastName
    account.phone = phone

    for (const guardian of mockDb.guardians.filter((g) => g.user === auth.user.id)) {
      guardian.first_name = firstName
      guardian.last_name = lastName
      guardian.phone = phone
    }

    return HttpResponse.json({
      id: account.id,
      first_name: account.first_name,
      last_name: account.last_name,
      email: account.email,
      phone: account.phone ?? '',
      children_count: buildParentChildrenList(auth.user).length,
    })
  }),
]
