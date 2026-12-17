import { apiFetch } from '../client'
import { buildQueryString } from '../pagination'
import type {
  ParentChildDto,
  ParentChildOverviewDto,
  ParentChildResultsDto,
  ParentNotificationsResponseDto,
  ParentProfileDto,
  ParentProfileUpdateInput,
  ParentSupportCreateInput,
  ParentSupportMessageDto,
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
  sequenceId?: string,
): Promise<ParentChildResultsDto> {
  return apiFetch<ParentChildResultsDto>(
    `/parent/children/${studentId}/results/${buildQueryString({ sequence: sequenceId })}`,
  )
}

export function listParentSupportMessages(): Promise<{ results: ParentSupportMessageDto[] }> {
  return apiFetch<{ results: ParentSupportMessageDto[] }>('/parent/support-messages/')
}

export function createParentSupportMessage(
  payload: ParentSupportCreateInput,
): Promise<ParentSupportMessageDto> {
  return apiFetch<ParentSupportMessageDto>('/parent/support-messages/', {
    method: 'POST',
    body: payload,
  })
}

export function listParentNotifications(): Promise<ParentNotificationsResponseDto> {
  return apiFetch<ParentNotificationsResponseDto>('/parent/notifications/')
}

export function markParentNotificationRead(notificationId: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/parent/notifications/${notificationId}/read/`, {
    method: 'POST',
  })
}

export function markAllParentNotificationsRead(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/parent/notifications/read-all/', {
    method: 'POST',
  })
}

export function getParentProfile(): Promise<ParentProfileDto> {
  return apiFetch<ParentProfileDto>('/parent/profile/')
}

export function updateParentProfile(
  payload: ParentProfileUpdateInput,
): Promise<ParentProfileDto> {
  return apiFetch<ParentProfileDto>('/parent/profile/', {
    method: 'PATCH',
    body: payload,
  })
}
