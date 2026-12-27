import { HttpResponse } from 'msw'
import type { FeatureKey } from '../types/auth'
import { authenticateBearer, mockDb, parentSchoolIds, teacherSchoolIds, userHasFeature } from './db'
import type { MockUserRecord } from './seed'
import { schoolIdsIn } from './spaces'

export const PHONE_REGEX = /^\+?[0-9 ]{8,15}$/
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone.trim())
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim())
}

export function resolveScopedSchool(
  request: Request,
  user: MockUserRecord,
): { schoolId: string } | { error: Response } {
  if (user.role === 'SUPER_ADMIN') {
    const headerSchool = request.headers.get('X-School-Id')
    if (!headerSchool) {
      return {
        error: HttpResponse.json(
          { detail: "L'en-tête X-School-Id est requis pour un SUPER_ADMIN." },
          { status: 400 },
        ),
      }
    }
    const found = mockDb.schools.find((s) => s.id === headerSchool && s.is_active)
    if (!found) {
      return {
        error: HttpResponse.json({ detail: 'École inconnue ou désactivée.' }, { status: 400 }),
      }
    }
    return { schoolId: found.id }
  }

  const requested = request.headers.get('X-School-Id')
  if (requested) {
    // Même réponse pour une école inconnue et une école non reliée à ce compte
    const linked =
      user.role === 'PARENT'
        ? parentSchoolIds(user)
        : user.role === 'TEACHER'
          ? teacherSchoolIds(user)
          : schoolIdsIn(user.id, user.role)
    return linked.includes(requested)
      ? { schoolId: requested }
      : { error: HttpResponse.json({ detail: 'École introuvable.' }, { status: 404 }) }
  }

  if (!user.schoolId) {
    return {
      error: HttpResponse.json({ detail: 'Aucune école rattachée.' }, { status: 400 }),
    }
  }
  return { schoolId: user.schoolId }
}

export function requireFeatureAccess(
  request: Request,
  feature: FeatureKey,
  requiredLevel: 'L' | 'E' | 'A',
  options: { requireSchoolHeader: false },
): { user: MockUserRecord; schoolId: string | null } | { error: Response }
export function requireFeatureAccess(
  request: Request,
  feature: FeatureKey,
  requiredLevel: 'L' | 'E' | 'A',
): { user: MockUserRecord; schoolId: string } | { error: Response }
export function requireFeatureAccess(
  request: Request,
  feature: FeatureKey,
  requiredLevel: 'L' | 'E' | 'A',
  options?: { requireSchoolHeader?: boolean },
): { user: MockUserRecord; schoolId: string | null } | { error: Response } {
  const user = authenticateBearer(request)
  if (!user) {
    return {
      error: HttpResponse.json({ detail: 'Authentification invalide.' }, { status: 401 }),
    }
  }
  if (!userHasFeature(user.role, feature, requiredLevel)) {
    return {
      error: HttpResponse.json(
        { detail: "Vous n'avez pas la permission d'effectuer cette action." },
        { status: 403 },
      ),
    }
  }
  if (options?.requireSchoolHeader === false) {
    return { user, schoolId: user.schoolId }
  }
  const scoped = resolveScopedSchool(request, user)
  if ('error' in scoped) {
    return { error: scoped.error }
  }
  return { user, schoolId: scoped.schoolId }
}

export function paginate<T>(items: T[], url: URL) {
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1') || 1)
  const rawSize = Number(url.searchParams.get('page_size') ?? '20') || 20
  const pageSize = Math.min(100, Math.max(1, rawSize))
  const start = (page - 1) * pageSize
  const results = items.slice(start, start + pageSize)
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  return {
    count: items.length,
    next: page < totalPages ? `?page=${page + 1}&page_size=${pageSize}` : null,
    previous: page > 1 ? `?page=${page - 1}&page_size=${pageSize}` : null,
    results,
  }
}

export function validateOrdering(url: URL, whitelist: readonly string[]): string | null | Response {
  const ordering = url.searchParams.get('ordering')
  if (!ordering) return null
  const stripped = ordering.replace(/^[-+]/, '')
  if (!whitelist.includes(stripped)) {
    return HttpResponse.json(
      { ordering: `Le champ de tri '${ordering}' n'est pas autorisé.` },
      { status: 400 },
    )
  }
  return ordering
}

export function applySort<T>(
  items: T[],
  ordering: string,
  getters: Record<string, (x: T) => string | number>,
): T[] {
  const desc = ordering.startsWith('-')
  const key = ordering.replace(/^[-+]/, '')
  const getter = getters[key]
  if (!getter) return items
  return [...items].sort((a, b) => {
    const va = getter(a)
    const vb = getter(b)
    if (va < vb) return desc ? 1 : -1
    if (va > vb) return desc ? -1 : 1
    return 0
  })
}

export function validatePasswordRules(
  password: string,
  user?: Pick<MockUserRecord, 'email' | 'first_name' | 'last_name'>,
): string[] {
  const errors: string[] = []
  if (password.length < 12) {
    errors.push('Ce mot de passe est trop court. Il doit contenir au moins 12 caractères.')
  }
  if (/^\d+$/.test(password)) {
    errors.push('Ce mot de passe ne peut pas être entièrement numérique.')
  }
  if (user) {
    const lower = password.toLowerCase()
    const localPart = user.email.split('@')[0]?.toLowerCase() ?? ''
    if (
      (localPart.length >= 3 && lower.includes(localPart)) ||
      (user.first_name.length >= 3 && lower.includes(user.first_name.toLowerCase())) ||
      (user.last_name.length >= 3 && lower.includes(user.last_name.toLowerCase()))
    ) {
      errors.push('Ce mot de passe est trop proche de vos informations personnelles.')
    }
  }
  return errors
}

export function getTeacherAssignedClassroomIds(user: MockUserRecord, schoolId: string): string[] {
  const teacherIds = mockDb.teachers
    .filter((t) => t.school === schoolId && t.user === user.id)
    .map((t) => t.id)
  if (teacherIds.length > 0) {
    const ids = mockDb.classroomTeachers
      .filter((ct) => ct.school === schoolId && teacherIds.includes(ct.teacher))
      .map((ct) => ct.classroom)
    return Array.from(new Set(ids))
  }
  return user.assignedClassroomIds
}

export function invalidateUserRefreshTokens(userId: string): void {
  for (const [token, uid] of mockDb.activeRefreshUserByToken.entries()) {
    if (uid === userId) {
      mockDb.activeRefreshUserByToken.delete(token)
    }
  }
}
