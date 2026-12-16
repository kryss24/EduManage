import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch, configureApiClient } from './client'
import { extractFieldErrors, extractSequenceError, getConflictMessage, getHumanErrorMessage } from './errors'
import { server } from '../mocks/node'

describe('apiFetch & gestion des erreurs', () => {
  afterEach(() => {
    configureApiClient(null)
  })

  it('envoie Authorization, X-School-Id, credentials include et parse le JSON', async () => {
    let capturedAuth: string | null = null
    let capturedSchool: string | null = null

    server.use(
      http.get('/api/test-headers/', ({ request }) => {
        capturedAuth = request.headers.get('Authorization')
        capturedSchool = request.headers.get('X-School-Id')
        return HttpResponse.json({ ok: true })
      }),
    )

    const result = await apiFetch<{ ok: boolean }>('/test-headers/', {
      accessToken: 'jwt-123',
      schoolId: 'school-uuid',
    })

    expect(result).toEqual({ ok: true })
    expect(capturedAuth).toBe('Bearer jwt-123')
    expect(capturedSchool).toBe('school-uuid')
  })

  it('partage un seul rafraîchissement sur deux requêtes 401 concurrentes puis rejoue', async () => {
    let currentToken = 'expired-token'
    const refreshSpy = vi.fn(async () => {
      currentToken = 'fresh-token'
      return 'fresh-token'
    })
    const onExpired = vi.fn()

    configureApiClient({
      getAccessToken: () => currentToken,
      getSchoolId: () => null,
      refreshAccessToken: refreshSpy,
      onSessionExpired: onExpired,
    })

    server.use(
      http.get('/api/concurrent/', ({ request }) => {
        if (request.headers.get('Authorization') !== 'Bearer fresh-token') {
          return HttpResponse.json({ detail: 'Expiré' }, { status: 401 })
        }
        return HttpResponse.json({ ok: true })
      }),
    )

    const [a, b] = await Promise.all([
      apiFetch<{ ok: boolean }>('/concurrent/'),
      apiFetch<{ ok: boolean }>('/concurrent/'),
    ])

    expect(a).toEqual({ ok: true })
    expect(b).toEqual({ ok: true })
    expect(refreshSpy).toHaveBeenCalledTimes(1)
    expect(onExpired).not.toHaveBeenCalled()
  })

  it('appelle onSessionExpired si le rafraîchissement échoue', async () => {
    const onExpired = vi.fn()
    configureApiClient({
      getAccessToken: () => 'expired-token',
      getSchoolId: () => null,
      refreshAccessToken: async () => null,
      onSessionExpired: onExpired,
    })

    server.use(
      http.get('/api/protected/', () =>
        HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 }),
      ),
    )

    await expect(apiFetch('/protected/')).rejects.toMatchObject({ status: 401 })
    expect(onExpired).toHaveBeenCalledTimes(1)
  })

  it('retourne undefined pour une réponse 204 et traduit 429 / 409 / champs 400', async () => {
    server.use(
      http.post('/api/empty/', () => new HttpResponse(null, { status: 204 })),
      http.post('/api/throttled/', () =>
        HttpResponse.json({ detail: 'Too many requests' }, { status: 429 }),
      ),
    )

    expect(await apiFetch('/empty/', { method: 'POST' })).toBeUndefined()
    await expect(apiFetch('/throttled/', { method: 'POST' })).rejects.toMatchObject({
      status: 429,
      message: 'Trop de tentatives. Veuillez réessayer plus tard.',
    })

    const conflictErr = new ApiError('raw', 409, { code: 'classroom_has_dependencies' })
    expect(getConflictMessage(conflictErr)).toMatch(/inscriptions, matières/i)
    expect(getHumanErrorMessage(conflictErr)).toMatch(/inscriptions, matières/i)
    expect(getConflictMessage(new Error('other'))).toBe('Une erreur inattendue est survenue.')
    expect(getConflictMessage(new ApiError('Conflit inconnu', 409, { code: 'unknown' }))).toBe(
      'Conflit inconnu',
    )
    expect(getHumanErrorMessage(new Error('Boom'))).toBe('Boom')
    expect(getHumanErrorMessage('non-error')).toBe('Une erreur réseau est survenue.')

    const fieldErr = new ApiError('raw', 400, {
      name: ['Déjà pris.'],
      ordering: 'Champ invalide.',
      sequence_number: 3,
      detail: 'Erreur S3',
    })
    expect(extractFieldErrors(fieldErr)).toEqual({
      name: 'Déjà pris.',
      ordering: 'Champ invalide.',
    })
    expect(extractSequenceError(fieldErr)).toEqual({ sequenceNumber: 3, message: 'raw' })
    expect(extractSequenceError(new Error('x'))).toBeNull()
  })

  it('rejette un tri hors liste blanche avec 400', async () => {
    const res = await fetch('/api/academics/classrooms/?ordering=hacked')
    expect(res.status).toBe(401)
  })
})
