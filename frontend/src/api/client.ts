export interface ApiErrorPayload {
  detail?: string
  code?: string
  sequence_number?: number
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

/** Un réseau trop faible ne doit pas bloquer la classe : après 20 s, l'envoi attendra. */
export function giveUp(): AbortSignal {
  const controller = new AbortController()
  setTimeout(() => controller.abort(), 20_000)
  return controller.signal
}

/** Le serveur a répondu non : recommencer donnerait la même réponse. */
export const isRefused = (error: unknown): boolean =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.status < 500 &&
  ![401, 408, 429].includes(error.status)

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  accessToken?: string | null
  schoolId?: string | null
  skipAuthRefresh?: boolean
}

interface AuthClientBridge {
  getAccessToken: () => string | null
  getSchoolId: () => string | null
  /** Espace ouvert, pour un compte qui en a plusieurs. */
  getSpace?: () => string | null
  refreshAccessToken: () => Promise<string | null>
  onSessionExpired: () => void
}

let bridge: AuthClientBridge | null = null
let activeRefreshPromise: Promise<string | null> | null = null

export function configureApiClient(nextBridge: AuthClientBridge | null): void {
  bridge = nextBridge
  activeRefreshPromise = null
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
  if (status === 429) {
    return 'Trop de tentatives. Veuillez réessayer plus tard.'
  }
  if (payload && typeof payload.detail === 'string' && payload.detail.trim().length > 0) {
    return payload.detail
  }
  if (payload) {
    for (const [key, value] of Object.entries(payload)) {
      if (key !== 'code' && key !== 'sequence_number') {
        if (Array.isArray(value) && typeof value[0] === 'string') {
          return value[0]
        }
        if (typeof value === 'string') {
          return value
        }
      }
    }
  }
  if (status === 401) return 'Session expirée ou non authentifiée.'
  if (status === 403) return 'Accès refusé.'
  if (status === 404) return 'Ressource introuvable.'
  return `Erreur serveur (${status}).`
}

function setSpaceHeader(headers: Headers): void {
  const space = bridge?.getSpace?.()
  if (space && !headers.has('X-Space')) headers.set('X-Space', space)
}

async function runSingleFlightRefresh(): Promise<string | null> {
  if (!bridge) return null
  if (!activeRefreshPromise) {
    activeRefreshPromise = bridge.refreshAccessToken().finally(() => {
      activeRefreshPromise = null
    })
  }
  return activeRefreshPromise
}

async function executeFetch<T>(
  path: string,
  options: ApiFetchOptions,
  tokenOverride?: string | null,
): Promise<{ ok: true; data: T } | { ok: false; status: number; payload: ApiErrorPayload | null }> {
  const {
    body,
    headers: customHeaders,
    accessToken,
    schoolId,
    skipAuthRefresh: _skip,
    ...rest
  } = options
  void _skip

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

  const effectiveToken = tokenOverride ?? accessToken ?? bridge?.getAccessToken() ?? null
  const effectiveSchoolId = schoolId ?? bridge?.getSchoolId() ?? null

  if (effectiveToken) {
    headers.set('Authorization', `Bearer ${effectiveToken}`)
  }
  if (effectiveSchoolId && !headers.has('X-School-Id')) {
    headers.set('X-School-Id', effectiveSchoolId)
  }
  setSpaceHeader(headers)

  const response = await fetch(buildUrl(path), {
    ...rest,
    headers,
    body: serializedBody,
    credentials: 'include',
  })

  if (response.status === 204) {
    return { ok: true, data: undefined as T }
  }

  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? ((await response.json()) as ApiErrorPayload) : null

  if (!response.ok) {
    return { ok: false, status: response.status, payload }
  }

  const data = payload !== null ? (payload as T) : ((await response.text()) as unknown as T)
  return { ok: true, data }
}

/**
 * Client HTTP centralisé pour l'API EduManage.
 * Gère les cookies HttpOnly, l'en-tête X-School-Id et le rafraîchissement 401 unique partagé.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const result = await executeFetch<T>(path, options)
  if (result.ok) {
    return result.data
  }

  if (result.status === 401 && !options.skipAuthRefresh && bridge) {
    const newToken = await runSingleFlightRefresh()
    if (newToken) {
      const retry = await executeFetch<T>(path, options, newToken)
      if (retry.ok) {
        return retry.data
      }
      throw new ApiError(
        extractErrorMessage(retry.status, retry.payload),
        retry.status,
        retry.payload,
      )
    }
    bridge.onSessionExpired()
  }

  throw new ApiError(
    extractErrorMessage(result.status, result.payload),
    result.status,
    result.payload,
  )
}

export function parseContentDispositionFilename(
  headerValue: string | null | undefined,
  fallback = 'document',
): string {
  if (!headerValue) return fallback
  const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(headerValue)
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''))
    } catch {
      return utf8Match[1].trim()
    }
  }
  const plainMatch = /filename="?([^";\n]+)"?/i.exec(headerValue)
  if (plainMatch?.[1]) {
    return plainMatch[1].trim()
  }
  return fallback
}

async function executeDownload(
  path: string,
  options: ApiFetchOptions,
  tokenOverride?: string | null,
): Promise<
  | { ok: true; blob: Blob; filename: string }
  | { ok: false; status: number; payload: ApiErrorPayload | null }
> {
  const {
    body,
    headers: customHeaders,
    accessToken,
    schoolId,
    skipAuthRefresh: _skip,
    ...rest
  } = options
  void _skip

  const headers = new Headers(customHeaders)
  const effectiveToken = tokenOverride ?? accessToken ?? bridge?.getAccessToken() ?? null
  const effectiveSchoolId = schoolId ?? bridge?.getSchoolId() ?? null

  if (effectiveToken) {
    headers.set('Authorization', `Bearer ${effectiveToken}`)
  }
  if (effectiveSchoolId && !headers.has('X-School-Id')) {
    headers.set('X-School-Id', effectiveSchoolId)
  }
  setSpaceHeader(headers)
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  const response = await fetch(buildUrl(path), {
    ...rest,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
  })

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? ''
    const payload = contentType.includes('application/json')
      ? ((await response.json()) as ApiErrorPayload)
      : null
    return { ok: false, status: response.status, payload }
  }

  const blob = await response.blob()
  const filename = parseContentDispositionFilename(
    response.headers.get('content-disposition'),
    'document',
  )
  return { ok: true, blob, filename }
}

export async function apiDownload(
  path: string,
  options: ApiFetchOptions = {},
): Promise<{ blob: Blob; filename: string }> {
  const result = await executeDownload(path, options)
  if (result.ok) {
    return { blob: result.blob, filename: result.filename }
  }

  if (result.status === 401 && !options.skipAuthRefresh && bridge) {
    const newToken = await runSingleFlightRefresh()
    if (newToken) {
      const retry = await executeDownload(path, options, newToken)
      if (retry.ok) {
        return { blob: retry.blob, filename: retry.filename }
      }
      throw new ApiError(
        extractErrorMessage(retry.status, retry.payload),
        retry.status,
        retry.payload,
      )
    }
    bridge.onSessionExpired()
  }

  throw new ApiError(
    extractErrorMessage(result.status, result.payload),
    result.status,
    result.payload,
  )
}
