export interface ApiErrorPayload {
  detail?: string
  code?: string
  [field: string]: unknown
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined
  readonly data: ApiErrorPayload | null

  constructor(
    message: string,
    status: number,
    data: ApiErrorPayload | null = null,
    code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
    this.code = code ?? (typeof data?.code === 'string' ? data.code : undefined)
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  accessToken?: string | null
  schoolId?: string | null
}

function getBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL
  return configured && configured.trim().length > 0 ? configured.replace(/\/$/, '') : '/api'
}

function buildUrl(path: string): string {
  if (/^https?:\/\//.test(path)) {
    return path
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${getBaseUrl()}${normalizedPath}`
}

function extractErrorMessage(status: number, payload: ApiErrorPayload | null): string {
  if (payload && typeof payload.detail === 'string' && payload.detail.trim().length > 0) {
    return payload.detail
  }
  if (status === 401) return 'Session expirée ou non authentifiée.'
  if (status === 403) return 'Accès refusé.'
  if (status === 404) return 'Ressource introuvable.'
  if (status === 429) return 'Trop de tentatives. Veuillez réessayer plus tard.'
  return `Erreur serveur (${status}).`
}

/**
 * Client HTTP centralisé pour l'API EduManage.
 * Envoie les cookies HttpOnly (refresh token) et gère les erreurs structurées DRF.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { body, headers: customHeaders, accessToken, schoolId, ...rest } = options

  const headers = new Headers(customHeaders)
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }

  let serializedBody: BodyInit | undefined
  if (body instanceof FormData) {
    serializedBody = body
  } else if (body !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    serializedBody = JSON.stringify(body)
  }

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }
  if (schoolId) {
    headers.set('X-School-Id', schoolId)
  }

  const response = await fetch(buildUrl(path), {
    ...rest,
    headers,
    body: serializedBody,
    credentials: 'include',
  })

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? ((await response.json()) as ApiErrorPayload) : null

  if (!response.ok) {
    throw new ApiError(extractErrorMessage(response.status, payload), response.status, payload)
  }

  return (payload ?? (await response.text())) as T
}
