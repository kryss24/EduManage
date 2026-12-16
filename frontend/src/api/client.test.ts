import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch } from './client'

describe('apiFetch', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('envoie Authorization, X-School-Id, credentials include et parse le JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await apiFetch<{ ok: boolean }>('/academics/context/', {
      accessToken: 'jwt-123',
      schoolId: 'school-uuid',
    })

    expect(result).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/academics/context/')
    expect(init.credentials).toBe('include')
    const headers = init.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer jwt-123')
    expect(headers.get('X-School-Id')).toBe('school-uuid')
  })

  it('retourne undefined pour une réponse 204', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))

    const result = await apiFetch<void>('/auth/logout/', { method: 'POST' })
    expect(result).toBeUndefined()
  })

  it('lève une ApiError structurée en cas de réponse HTTP en erreur', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: 'Année archivée.', code: 'year_archived' }), {
          status: 409,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    )

    await expect(apiFetch('/academics/years/1/', { method: 'DELETE' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'year_archived',
      message: 'Année archivée.',
    } satisfies Partial<ApiError>)
  })
})
