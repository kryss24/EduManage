import * as authApi from '../api/resources/auth'
import { loadLastSchool, loadLastSpace } from '../features/offline/db'
import type { AuthSchool, AuthSession, SpaceRole } from '../types/auth'

export function toSession({
  user,
  school,
  permissions,
  spaces,
  pending_spaces,
}: AuthSession): AuthSession {
  return { user, school, permissions, spaces, pending_spaces }
}

/** Le compte réunit deux espaces, ou une demande d'école en ouvrirait un second. */
export function hasSpaceChoice(session: AuthSession | null): boolean {
  return (session?.spaces?.length ?? 0) + (session?.pending_spaces?.length ?? 0) > 1
}

export interface OpenedSession {
  session: AuthSession
  /** `null` : rien à choisir, ou l'espace voulu n'est plus accessible. */
  space: SpaceRole | null
}

/** Session relue dans l'espace voulu. */
export async function loadSession(
  wanted: SpaceRole | null,
  token?: string | null,
): Promise<OpenedSession> {
  const me = await authApi.getMe(token)
  if (!wanted || !hasSpaceChoice(me) || !me.spaces?.includes(wanted)) {
    return { session: toSession(me), space: null }
  }
  const inSpace = me.user.role === wanted ? me : await authApi.getMe(token, wanted)
  return { session: toSession(inSpace), space: wanted }
}

/** Page rechargée : la personne retrouve l'espace et l'école qu'elle avait ouverts. */
export async function restoreSession(
  token: string,
): Promise<OpenedSession & { school: AuthSchool | null }> {
  const me = await authApi.getMe(token)
  const lastSpace = hasSpaceChoice(me) ? await loadLastSpace(me.user.id).catch(() => null) : null
  const opened = lastSpace
    ? await loadSession(lastSpace, token)
    : { session: toSession(me), space: null }
  const { user } = opened.session
  const school = user.role === 'TEACHER' ? await loadLastSchool(user.id).catch(() => null) : null
  return { ...opened, school }
}
