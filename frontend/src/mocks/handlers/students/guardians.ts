import { http, HttpResponse } from 'msw'
import type {
  GuardianOptionDto,
  GuardianRelationship,
  GuardianInput,
} from '../../../api/types/students'
import { guardianHasAccount, openGuardianAccount } from '../../accountInvitations'
import { applySimulation, mockDb, nextMockUuid } from '../../db'
import { requireFeatureAccess, paginate } from '../../helpers'
import { validateGuardianInputs, upsertGuardianForSchool } from './helpers'

export const guardianHandlers = [
  // ---- Tuteurs ----
  http.get('/api/guardians/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const url = new URL(request.url)
    const search = url.searchParams.get('search')?.trim().toLowerCase()

    let items: GuardianOptionDto[] = mockDb.guardians
      .filter((g) => g.school === schoolId)
      .map((g) => ({
        id: g.id,
        school: g.school,
        first_name: g.first_name,
        last_name: g.last_name,
        phone: g.phone,
        email: g.email || undefined,
        has_account: guardianHasAccount(g),
      }))

    if (search) {
      items = items.filter(
        (g) =>
          g.first_name.toLowerCase().includes(search) ||
          g.last_name.toLowerCase().includes(search) ||
          g.phone.toLowerCase().includes(search),
      )
    }

    return HttpResponse.json(paginate(items, url))
  }),

  http.patch('/api/guardians/:id/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error

    const guardian = mockDb.guardians.find((g) => g.id === params.id && g.school === auth.schoolId)
    if (!guardian) {
      return HttpResponse.json({ detail: 'Tuteur introuvable.' }, { status: 404 })
    }
    const body = (await request.json()) as Partial<GuardianInput>
    const phone = body.phone?.trim()
    if (body.last_name !== undefined && !body.last_name.trim()) {
      return HttpResponse.json({ last_name: ['Le nom est obligatoire.'] }, { status: 400 })
    }
    if (
      phone &&
      mockDb.guardians.some(
        (g) => g.id !== guardian.id && g.school === auth.schoolId && g.phone === phone,
      )
    ) {
      return HttpResponse.json(
        {
          code: 'guardian_phone_exists',
          detail: 'Un autre tuteur de l’école a déjà ce numéro.',
        },
        { status: 409 },
      )
    }
    if (body.create_account) {
      const email = body.email ?? guardian.email
      const refusal = openGuardianAccount(Object.assign(guardian, { email }))
      if (refusal) return HttpResponse.json({ email: [refusal] }, { status: 400 })
    }
    guardian.first_name = body.first_name?.trim() ?? guardian.first_name
    guardian.last_name = body.last_name?.trim() ?? guardian.last_name
    guardian.phone = phone ?? guardian.phone
    guardian.email = body.email?.trim() ?? guardian.email
    const { id, school, first_name, last_name, email } = guardian
    return HttpResponse.json({
      id,
      school,
      first_name,
      last_name,
      phone: guardian.phone,
      email,
      has_account: guardianHasAccount(guardian),
      warnings: [],
    })
  }),

  http.post('/api/students/:id/guardians/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const body = (await request.json()) as
      | { guardian_id: string; relationship?: GuardianRelationship; create_account?: boolean }
      | GuardianInput

    let guardianId: string
    const relationship: GuardianRelationship = body.relationship ?? 'TUTOR'

    if ('guardian_id' in body && body.guardian_id) {
      const existing = mockDb.guardians.find(
        (g) => g.id === body.guardian_id && g.school === schoolId,
      )
      if (!existing) {
        return HttpResponse.json({ detail: 'Tuteur introuvable.' }, { status: 404 })
      }
      guardianId = existing.id
    } else {
      const validation = validateGuardianInputs([body], schoolId)
      if (validation.error || validation.items.length === 0) {
        return HttpResponse.json(
          { detail: validation.error ?? 'Données tuteur invalides.' },
          { status: 400 },
        )
      }
      guardianId = upsertGuardianForSchool(schoolId, validation.items[0]!)
    }

    if (
      mockDb.studentGuardians.some(
        (sg) => sg.school === schoolId && sg.student === student.id && sg.guardian === guardianId,
      )
    ) {
      return HttpResponse.json(
        { detail: 'Ce tuteur est déjà rattaché à cet élève.', code: 'guardian_already_linked' },
        { status: 409 },
      )
    }

    const guardian = mockDb.guardians.find((g) => g.id === guardianId)!
    const refusal = body.create_account ? openGuardianAccount(guardian) : null
    if (refusal) return HttpResponse.json({ email: [refusal] }, { status: 400 })

    mockDb.studentGuardians.push({
      id: nextMockUuid('cccccccc'),
      school: schoolId,
      student: student.id,
      guardian: guardianId,
      relationship,
    })

    return HttpResponse.json(
      {
        guardian_id: guardian.id,
        first_name: guardian.first_name,
        last_name: guardian.last_name,
        phone: guardian.phone,
        email: guardian.email || undefined,
        relationship,
        has_account: guardianHasAccount(guardian),
        warnings: [],
      },
      { status: 201 },
    )
  }),

  http.delete('/api/students/:id/guardians/:guardianId/', async ({ request, params }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const auth = requireFeatureAccess(request, 'students', 'A')
    if ('error' in auth) return auth.error
    const schoolId = auth.schoolId!

    const student = mockDb.students.find((s) => s.id === params.id && s.school === schoolId)
    if (!student) {
      return HttpResponse.json({ detail: 'Élève introuvable.' }, { status: 404 })
    }

    const links = mockDb.studentGuardians.filter(
      (sg) => sg.school === schoolId && sg.student === student.id,
    )
    const target = links.find((sg) => sg.guardian === params.guardianId)
    if (!target) {
      return HttpResponse.json({ detail: 'Tuteur non rattaché à cet élève.' }, { status: 404 })
    }
    if (links.length <= 1) {
      return HttpResponse.json(
        {
          detail: 'Un élève doit conserver au moins un tuteur rattaché.',
          code: 'last_guardian_required',
        },
        { status: 409 },
      )
    }

    mockDb.studentGuardians = mockDb.studentGuardians.filter((sg) => sg.id !== target.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
