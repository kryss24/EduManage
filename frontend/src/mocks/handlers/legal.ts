import { http, HttpResponse } from 'msw'
import type { ParentConsentsInput, PublisherInput } from '../../api/types/legal'
import { applySimulation, mockDb } from '../db'
import { isValidEmail, isValidPhone, requireFeatureAccess } from '../helpers'
import { childrenOf, type MockConsentRecord } from '../legal'
import { EMPTY_PUBLISHER, TERMS_VERSION } from '../seed/legal'
import { requireParentUser } from './parent/helpers'

const LIMITS: Record<string, number> = {
  name: 150,
  legal_form: 100,
  address: 200,
  city: 100,
  country: 100,
  trade_register: 50,
  tax_id: 50,
  publication_director: 150,
  contact_email: 254,
  phone: 20,
  host: 300,
}

function validatePublisher(input: PublisherInput): Record<string, string[]> {
  const errors: Record<string, string[]> = {}
  for (const [key, value] of Object.entries(input)) {
    const limit = LIMITS[key]
    if (limit && (typeof value !== 'string' || value.length > limit)) {
      errors[key] = [`${limit} caractères au maximum.`]
    }
  }
  if (input.contact_email && !isValidEmail(input.contact_email)) {
    errors.contact_email = ['Adresse e-mail invalide.']
  }
  if (input.phone && !isValidPhone(input.phone)) errors.phone = ['Numéro de téléphone invalide.']
  return errors
}

const NO_CONSENT = { accepted_version: null, accepted_at: null, photo_consents: {} }

function serializeConsents(userId: string) {
  const { accepted_version, accepted_at, photo_consents }: MockConsentRecord =
    mockDb.parentConsents.get(userId) ?? NO_CONSENT
  const mine = childrenOf(userId)
  return {
    terms_version: TERMS_VERSION,
    accepted_version,
    accepted_at,
    children: mockDb.students
      .filter((student) => mine.has(student.id))
      .map(({ id, first_name }) => ({
        student_id: id,
        first_name,
        photo_consent: photo_consents[id] ?? null,
      })),
  }
}

export const legalHandlers = [
  http.get('/api/publisher/', async () => {
    const sim = await applySimulation()
    return sim ?? HttpResponse.json(mockDb.publisher)
  }),

  http.patch('/api/publisher/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
    if ('error' in auth) return auth.error

    const input = (await request.json()) as PublisherInput
    const errors = validatePublisher(input)
    if (Object.keys(errors).length > 0) return HttpResponse.json(errors, { status: 400 })

    const accepted = Object.fromEntries(
      Object.entries(input)
        .filter(([key]) => key in EMPTY_PUBLISHER && key !== 'updated_at')
        .map(([key, value]) => [key, value.trim()]),
    )
    Object.assign(mockDb.publisher, accepted, { updated_at: new Date().toISOString() })
    return HttpResponse.json(mockDb.publisher)
  }),

  http.get('/api/parent/consents/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireParentUser(request)
    return 'error' in auth ? auth.error : HttpResponse.json(serializeConsents(auth.user.id))
  }),

  http.patch('/api/parent/consents/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim
    const auth = requireParentUser(request)
    if ('error' in auth) return auth.error
    const { accepted_version, photo_consents = {} } = (await request.json()) as ParentConsentsInput

    if (accepted_version !== undefined && accepted_version !== TERMS_VERSION) {
      return HttpResponse.json(
        { detail: 'Les conditions ont changé. Relisez-les.', code: 'terms_outdated' },
        { status: 409 },
      )
    }
    const id = auth.user.id
    const mine = childrenOf(id)
    const isValid = Object.entries(photo_consents).every(
      ([student, choice]) => mine.has(student) && ['ALLOWED', 'REFUSED'].includes(choice),
    )
    if (!isValid) {
      return HttpResponse.json({ photo_consents: ['Choix invalide.'] }, { status: 400 })
    }

    const current: MockConsentRecord = mockDb.parentConsents.get(id) ?? NO_CONSENT
    mockDb.parentConsents.set(id, {
      ...current,
      ...(accepted_version && { accepted_version, accepted_at: new Date().toISOString() }),
      photo_consents: { ...current.photo_consents, ...photo_consents },
    })
    for (const student of mockDb.students) {
      if (photo_consents[student.id] === 'REFUSED') student.photo_url = null
    }
    return HttpResponse.json(serializeConsents(id))
  }),
]
