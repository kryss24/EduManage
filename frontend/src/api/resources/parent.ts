import { apiFetch } from '../client'
import { buildQueryString } from '../pagination'
import type {
  ParentChildDto,
  ParentChildOverviewDto,
  ParentChildResultsDto,
  ParentNotificationsResponseDto,
  ParentProfileDto,
  ParentProfileUpdateInput,
  ParentSchoolsResponseDto,
} from '../types/parent'

export function listParentChildren(): Promise<{ results: ParentChildDto[] }> {
  return apiFetch<{ results: ParentChildDto[] }>('/parent/children/')
}

export function getParentChildOverview(
  studentId: string,
  sequenceId?: string,
): Promise<ParentChildOverviewDto> {
  return apiFetch<ParentChildOverviewDto>(
    `/parent/children/${studentId}/overview/${buildQueryString({ sequence: sequenceId })}`,
  )
}

export function getParentChildResults(
  studentId: string,
  { sequence, year }: { sequence?: string; year?: string } = {},
): Promise<ParentChildResultsDto> {
  return apiFetch<ParentChildResultsDto>(
    `/parent/children/${studentId}/results/${buildQueryString({ sequence, academic_year: year })}`,
  )
}

export function listParentNotifications(school?: string): Promise<ParentNotificationsResponseDto> {
  return apiFetch<ParentNotificationsResponseDto>(
    `/parent/notifications/${buildQueryString({ school })}`,
  )
}

/** Réponse légère, faite pour être demandée souvent. */
export function getUnreadNotificationCount(): Promise<{ unread_count: number }> {
  return apiFetch<{ unread_count: number }>('/parent/notifications/unread-count/')
}

export function markParentNotificationRead(notificationId: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/parent/notifications/${notificationId}/read/`, {
    method: 'POST',
  })
}

export function markAllParentNotificationsRead(school?: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/parent/notifications/read-all/', {
    method: 'POST',
    body: school ? { school } : {},
  })
}

export function listParentSchools(): Promise<ParentSchoolsResponseDto> {
  return apiFetch<ParentSchoolsResponseDto>('/parent/schools/')
}

export function answerParentSchoolRequest(id: string, accept: boolean): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(
    `/parent/school-requests/${id}/${accept ? 'accept' : 'refuse'}/`,
    { method: 'POST' },
  )
}

export function getParentProfile(): Promise<ParentProfileDto> {
  return apiFetch<ParentProfileDto>('/parent/profile/')
}

export function updateParentProfile(payload: ParentProfileUpdateInput): Promise<ParentProfileDto> {
  return apiFetch<ParentProfileDto>('/parent/profile/', {
    method: 'PATCH',
    body: payload,
  })
}
