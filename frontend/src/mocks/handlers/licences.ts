import { http, HttpResponse } from 'msw'
import type { LicenceDto, LicenceInput } from '../../api/types/licences'
import { MODULES } from '../../config/modules'
import { includedLicences } from '../../features/licences/composition'
import { applySimulation, mockDb } from '../db'
import { requireFeatureAccess } from '../helpers'

const NAME_LIMIT = 60

async function guard(request: Request) {
  const sim = await applySimulation()
  if (sim) return sim
  const auth = requireFeatureAccess(request, 'tenants', 'A', { requireSchoolHeader: false })
  return 'error' in auth ? auth.error : null
}

/** Erreur à renvoyer, ou `null`. `next` est la licence telle qu'elle serait enregistrée. */
function refuse(next: LicenceDto): Response | null {
  const others = mockDb.licences.filter((licence) => licence.id !== next.id)
  const errors: Record<string, string[]> = {}
  if (!next.name) errors.name = ['Donnez un nom à la licence.']
  else if (next.name.length > NAME_LIMIT) errors.name = [`${NAME_LIMIT} caractères au maximum.`]
  else if (others.some(({ name }) => name.toLowerCase() === next.name.toLowerCase())) {
    errors.name = ['Une licence porte déjà ce nom.']
  }
  const known = new Set<string>(MODULES.map((module) => module.key))
  if (next.modules.some((key) => !known.has(key))) errors.modules = ['Module inconnu.']
  if (next.includes.some((id) => id !== next.id && !others.some((item) => item.id === id))) {
    errors.includes = ['Licence introuvable.']
  }
  if (Object.keys(errors).length > 0) return HttpResponse.json(errors, { status: 400 })

  const loops = others
    .filter((licence) => next.includes.includes(licence.id))
    .some((licence) =>
      includedLicences(licence, [...others, next]).some((included) => included.id === next.id),
    )
  return loops || next.includes.includes(next.id)
    ? HttpResponse.json(
        { detail: 'Deux licences ne peuvent pas se contenir.', code: 'licence_cycle' },
        { status: 409 },
      )
    : null
}

const notFound = () => HttpResponse.json({ detail: 'Introuvable.' }, { status: 404 })

const merge = (licence: LicenceDto, input: LicenceInput): LicenceDto => ({
  id: licence.id,
  name: (input.name ?? licence.name).trim(),
  modules: [...new Set(input.modules ?? licence.modules)],
  includes: [...new Set(input.includes ?? licence.includes)],
  updated_at: new Date().toISOString(),
})

export const licencesHandlers = [
  http.get('/api/licences/', async ({ request }) => {
    return (await guard(request)) ?? HttpResponse.json(mockDb.licences)
  }),

  http.post('/api/licences/', async ({ request }) => {
    const denied = await guard(request)
    if (denied) return denied
    const empty = { id: crypto.randomUUID(), name: '', modules: [], includes: [], updated_at: '' }
    const licence = merge(empty, (await request.json()) as LicenceInput)
    const error = refuse(licence)
    if (error) return error
    mockDb.licences.push(licence)
    return HttpResponse.json(licence, { status: 201 })
  }),

  http.patch('/api/licences/:id/', async ({ request, params }) => {
    const denied = await guard(request)
    if (denied) return denied
    const index = mockDb.licences.findIndex((licence) => licence.id === params.id)
    const current = mockDb.licences[index]
    if (!current) return notFound()
    const licence = merge(current, (await request.json()) as LicenceInput)
    const error = refuse(licence)
    if (error) return error
    mockDb.licences[index] = licence
    return HttpResponse.json(licence)
  }),

  http.delete('/api/licences/:id/', async ({ request, params }) => {
    const denied = await guard(request)
    if (denied) return denied
    const index = mockDb.licences.findIndex((licence) => licence.id === params.id)
    if (index < 0) return notFound()
    if (mockDb.licences.some((licence) => licence.includes.includes(String(params.id)))) {
      return HttpResponse.json(
        { detail: 'Une autre licence reprend celle-ci.', code: 'licence_included' },
        { status: 409 },
      )
    }
    mockDb.licences.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),
]
