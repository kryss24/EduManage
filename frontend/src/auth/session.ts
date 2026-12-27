import * as authApi from '../api/resources/auth'
import { loadLastSchool, loadLastSpace } from '../features/offline/db'
import type { AuthSchool, AuthSession, OpenedSpace } from '../types/auth'

export function toSession({
  user,
  school,
  permissions,
  spaces,
  pending_spaces,
  posts,
}: AuthSession): AuthSession {
  return { user, school, permissions, spaces, pending_spaces, posts }
}

/**
 * Le compte réunit plusieurs rôles, ou une demande d'école en ouvrirait un autre. Un enseignant
 * de plusieurs écoles, sans autre rôle, a déjà sa propre page de choix.
 */
export function hasSpaceChoice(session: AuthSession | null): boolean {
  const roles = (session?.spaces?.length ?? 0) + (session?.pending_spaces?.length ?? 0)
  const staffPosts = session?.posts?.filter((post) => post.role !== 'TEACHER') ?? []
  return roles > 1 || staffPosts.length > 1
}

function canOpen(session: AuthSession, { space, school }: OpenedSpace): boolean {
  if (space === 'PARENT') return session.spaces?.includes('PARENT') ?? false
  return session.posts?.some((p) => p.role === space && p.school.id === school.id) ?? false
}

export interface OpenedSession {
  session: AuthSession
  /** `null` : rien à choisir, ou ce qui était voulu n'est plus accessible. */
  opened: OpenedSpace | null
}

/** Session relue dans l'espace ou le poste voulu. */
export async function loadSession(
  wanted: OpenedSpace | null,
  token?: string | null,
): Promise<OpenedSession> {
  const me = await authApi.getMe(token)
  if (!wanted || !hasSpaceChoice(me) || !canOpen(me, wanted)) {
    return { session: toSession(me), opened: null }
  }
  const inSpace =
    me.user.role === wanted.space ? me : await authApi.getMe(token, wanted.space, wanted.school?.id)
  return { session: toSession(inSpace), opened: wanted }
}

/** Page rechargée : la personne retrouve le poste et l'école qu'elle avait ouverts. */
export async function restoreSession(
  token: string,
): Promise<OpenedSession & { school: AuthSchool | null }> {
  const me = await authApi.getMe(token)
  if (hasSpaceChoice(me)) {
    const last = await loadLastSpace(me.user.id).catch(() => null)
    const restored = last ? await loadSession(last, token) : null
    if (restored) return { ...restored, school: restored.opened?.school ?? null }
    return { session: toSession(me), opened: null, school: null }
  }
  const { user } = me
  const school = user.role === 'TEACHER' ? await loadLastSchool(user.id).catch(() => null) : null
  return { session: toSession(me), opened: null, school }
}
