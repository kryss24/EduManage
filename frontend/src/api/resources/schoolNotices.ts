import { apiFetch } from '../client'
import type { SchoolNoticeDto, SchoolNoticeInput } from '../types/schoolNotices'

/** `schoolId` : école de l'enfant affiché, pour un parent qui en a plusieurs. */
export function listSchoolNotices(schoolId?: string): Promise<{ results: SchoolNoticeDto[] }> {
  return apiFetch<{ results: SchoolNoticeDto[] }>('/school-notices/', { schoolId })
}

export function createSchoolNotice(payload: SchoolNoticeInput): Promise<SchoolNoticeDto> {
  return apiFetch<SchoolNoticeDto>('/school-notices/', { method: 'POST', body: payload })
}

export function updateSchoolNotice(
  id: string,
  payload: SchoolNoticeInput,
): Promise<SchoolNoticeDto> {
  return apiFetch<SchoolNoticeDto>(`/school-notices/${id}/`, { method: 'PATCH', body: payload })
}

/** `updated_at` : version relue par la direction ; 409 si l'auteur l'a modifiée depuis. */
export function publishSchoolNotice(id: string, updatedAt: string): Promise<SchoolNoticeDto> {
  return apiFetch<SchoolNoticeDto>(`/school-notices/${id}/publish/`, {
    method: 'POST',
    body: { updated_at: updatedAt },
  })
}

export function rejectSchoolNotice(
  id: string,
  updatedAt: string,
  reason: string,
): Promise<SchoolNoticeDto> {
  return apiFetch<SchoolNoticeDto>(`/school-notices/${id}/reject/`, {
    method: 'POST',
    body: { updated_at: updatedAt, reason },
  })
}

export function deleteSchoolNotice(id: string): Promise<void> {
  return apiFetch<void>(`/school-notices/${id}/`, { method: 'DELETE' })
}
