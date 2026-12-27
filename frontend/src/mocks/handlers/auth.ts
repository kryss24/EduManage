import { http, HttpResponse } from 'msw'
import {
  applySimulation,
  authenticateBearer,
  buildMockAuthPayload,
  mockDb,
} from '../db'
import { accountOf, inSpace } from '../spaces'
import { invalidateUserRefreshTokens, isValidEmail, validatePasswordRules } from '../helpers'

const REFRESH_COOKIE_NAME = 'edumanage_mock_refresh'
const MAX_LOGIN_ATTEMPTS = 5
let tokenCounter = 1

function makeAccessToken(userId: string): string {
  tokenCounter += 1
  return `mock-access-::${userId}::${tokenCounter}`
}

function makeRefreshToken(userId: string): string {
  tokenCounter += 1
  const token = `mock-refresh-${userId}-${tokenCounter}`
  mockDb.activeRefreshUserByToken.set(token, userId)
  return token
}

function readCookie(cookieHeader: string | null, name: string): string | null {
  const source =
    cookieHeader ||
    (typeof document !== 'undefined' ? document.cookie : '')
  if (!source) return null
  for (const part of source.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=')
    if (rawKey === name) {
      return decodeURIComponent(rest.join('='))
    }
  }
  return null
}

function setBrowserCookie(value: string, maxAgeSeconds: number): void {
  if (typeof document !== 'undefined') {
    document.cookie = `${REFRESH_COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax`
  }
}

export const authHandlers = [
  http.post('/api/auth/login/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const body = (await request.json()) as { email?: string; password?: string }
    const email = (body.email ?? '').trim().toLowerCase()
    const password = body.password ?? ''

    const failures = mockDb.failedAttemptsByEmail[email] ?? 0
    if (failures >= MAX_LOGIN_ATTEMPTS) {
      return HttpResponse.json({ detail: 'Identifiants invalides.' }, { status: 429 })
    }

    const user = mockDb.users.find((u) => u.email.toLowerCase() === email)
    const school = user?.schoolId
      ? mockDb.schools.find((s) => s.id === user.schoolId)
      : null
    const schoolUsable = user?.role === 'SUPER_ADMIN' || Boolean(school?.is_active)

    if (!user || !user.isActive || !schoolUsable || user.password !== password) {
      mockDb.failedAttemptsByEmail[email] = failures + 1
      return HttpResponse.json({ detail: 'Identifiants invalides.' }, { status: 401 })
    }

    mockDb.failedAttemptsByEmail[email] = 0
    const access = makeAccessToken(user.id)
    const refresh = makeRefreshToken(user.id)
    setBrowserCookie(refresh, 8 * 3600)

    return HttpResponse.json(
      {
        access,
        // L'espace demandé ne compte pas ici : le compte se connecte, il choisit ensuite
        ...buildMockAuthPayload(inSpace(user, null)),
      },
      {
        status: 200,
        headers: {
          'Set-Cookie': `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refresh)}; Path=/; HttpOnly; SameSite=Lax`,
        },
      },
    )
  }),

  http.post('/api/auth/refresh/', async ({ request }) => {
    const sim = await applySimulation(true)
    if (sim) return sim

    const refresh = readCookie(request.headers.get('cookie'), REFRESH_COOKIE_NAME)
    if (!refresh) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }

    const userId = mockDb.activeRefreshUserByToken.get(refresh)
    if (!userId) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }

    const user = mockDb.users.find((u) => u.id === userId)
    if (!user || !user.isActive) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }

    // Rotation du refresh token
    mockDb.activeRefreshUserByToken.delete(refresh)
    const nextRefresh = makeRefreshToken(user.id)
    const access = makeAccessToken(user.id)
    setBrowserCookie(nextRefresh, 8 * 3600)

    return HttpResponse.json(
      { access },
      {
        status: 200,
        headers: {
          'Set-Cookie': `${REFRESH_COOKIE_NAME}=${encodeURIComponent(nextRefresh)}; Path=/; HttpOnly; SameSite=Lax`,
        },
      },
    )
  }),

  http.post('/api/auth/logout/', async ({ request }) => {
    const sim = await applySimulation(true)
    if (sim) return sim

    const refresh = readCookie(request.headers.get('cookie'), REFRESH_COOKIE_NAME)
    if (refresh) {
      mockDb.activeRefreshUserByToken.delete(refresh)
    }
    setBrowserCookie('', 0)
    return new HttpResponse(null, {
      status: 204,
      headers: {
        'Set-Cookie': `${REFRESH_COOKIE_NAME}=; Path=/; Max-Age=0`,
      },
    })
  }),

  http.get('/api/auth/me/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const user = authenticateBearer(request)
    if (!user) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }

    return HttpResponse.json(buildMockAuthPayload(user), { status: 200 })
  }),

  http.post('/api/auth/change-password/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const user = authenticateBearer(request)
    if (!user) {
      return HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 })
    }

    const body = (await request.json()) as { old_password?: string; new_password?: string }
    if (!body.old_password || body.old_password !== user.password) {
      return HttpResponse.json(
        { old_password: ['Ancien mot de passe incorrect.'] },
        { status: 400 },
      )
    }

    const next = body.new_password ?? ''
    const errors = validatePasswordRules(next, user)
    if (errors.length > 0) {
      return HttpResponse.json({ new_password: errors }, { status: 400 })
    }

    accountOf(user).password = next
    invalidateUserRefreshTokens(user.id)
    setBrowserCookie('', 0)

    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/auth/password-reset/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const body = (await request.json()) as { email?: string }
    const email = (body.email ?? '').trim().toLowerCase()
    if (!isValidEmail(email)) {
      return HttpResponse.json(
        { email: ['Saisissez une adresse e-mail valide.'] },
        { status: 400 },
      )
    }

    const user = mockDb.users.find((u) => u.email.toLowerCase() === email)
    if (user && user.isActive) {
      const schoolUsable =
        user.role === 'SUPER_ADMIN' ||
        Boolean(user.schoolId && mockDb.schools.find((s) => s.id === user.schoolId)?.is_active)
      if (schoolUsable) {
        const token = `reset-${user.id}-${Date.now()}`
        mockDb.passwordResetTokens.set(token, {
          userId: user.id,
          expiresAt: Date.now() + 60 * 60 * 1000,
        })
      }
    }

    // Réponse strictement identique (anti-énumération) que le compte existe ou non
    return HttpResponse.json(
      {
        detail:
          "Si un compte actif correspond à cette adresse e-mail, un lien de réinitialisation vient d'être envoyé.",
      },
      { status: 200 },
    )
  }),

  http.post('/api/auth/password-reset/confirm/', async ({ request }) => {
    const sim = await applySimulation()
    if (sim) return sim

    const body = (await request.json()) as {
      token?: string
      new_password?: string
      confirm_password?: string
    }

    const token = (body.token ?? '').trim()
    const newPassword = body.new_password ?? ''
    const confirmPassword = body.confirm_password ?? ''

    if (!token) {
      return HttpResponse.json(
        {
          detail: 'Ce lien de réinitialisation est invalide ou a expiré.',
          code: 'invalid_or_expired_token',
        },
        { status: 400 },
      )
    }

    const entry = mockDb.passwordResetTokens.get(token)
    if (!entry || entry.expiresAt < Date.now()) {
      mockDb.passwordResetTokens.delete(token)
      return HttpResponse.json(
        {
          detail: 'Ce lien de réinitialisation est invalide ou a expiré.',
          code: 'invalid_or_expired_token',
        },
        { status: 400 },
      )
    }

    const user = mockDb.users.find((u) => u.id === entry.userId)
    if (!user || !user.isActive) {
      return HttpResponse.json(
        {
          detail: 'Ce lien de réinitialisation est invalide ou a expiré.',
          code: 'invalid_or_expired_token',
        },
        { status: 400 },
      )
    }

    if (newPassword !== confirmPassword) {
      return HttpResponse.json(
        { confirm_password: ['Les deux mots de passe ne correspondent pas.'] },
        { status: 400 },
      )
    }

    const pwdErrors = validatePasswordRules(newPassword, user)
    if (pwdErrors.length > 0) {
      return HttpResponse.json({ new_password: pwdErrors }, { status: 400 })
    }

    user.password = newPassword
    mockDb.passwordResetTokens.delete(token)
    invalidateUserRefreshTokens(user.id)

    return HttpResponse.json(
      {
        detail:
          'Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.',
      },
      { status: 200 },
    )
  }),
]
