import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse } from '../pagination'
import type {
  SupportCreateInput,
  SupportListParams,
  SupportMessageInput,
  SupportRequestDto,
  SupportThreadDto,
} from '../types/support'

/** Les deux parties lisent le même échange, chacune par ses propres routes. */
export type SupportSide = 'parent' | 'school'

const BASE: Record<SupportSide, string> = {
  parent: '/parent/support-requests/',
  school: '/support-requests/',
}

export function listSupportRequests(
  side: SupportSide,
  params: SupportListParams = {},
): Promise<PaginatedResponse<SupportRequestDto>> {
  return apiFetch(`${BASE[side]}${buildQueryString({ ...params })}`)
}

export function getSupportThread(side: SupportSide, id: string): Promise<SupportThreadDto> {
  return apiFetch(`${BASE[side]}${id}/`)
}

export function createSupportRequest(payload: SupportCreateInput): Promise<SupportThreadDto> {
  return apiFetch(BASE.parent, { method: 'POST', body: payload })
}

export function sendSupportMessage(
  side: SupportSide,
  id: string,
  payload: SupportMessageInput,
): Promise<SupportThreadDto> {
  return apiFetch(`${BASE[side]}${id}/messages/`, { method: 'POST', body: payload })
}

export function resolveSupportRequest(side: SupportSide, id: string): Promise<SupportThreadDto> {
  return apiFetch(`${BASE[side]}${id}/resolve/`, { method: 'POST' })
}
