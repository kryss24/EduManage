import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse, type PaginationParams } from '../pagination'
import type {
  BulkSubjectsInput,
  BulkSubjectsResponse,
  SubjectDto,
  SubjectInput,
} from '../types/teachersSubjects'

export interface ListSubjectsParams extends PaginationParams {
  classroom?: string
  academic_year?: string
  teacher?: string
  search?: string
  ordering?: 'name' | '-name' | 'coefficient' | '-coefficient'
}

export function listSubjects(
  params: ListSubjectsParams = {},
): Promise<PaginatedResponse<SubjectDto>> {
  return apiFetch<PaginatedResponse<SubjectDto>>(`/subjects/${buildQueryString({ ...params })}`)
}

/** Charge toutes les pages (100 lignes maximum par page côté API). */
export async function listAllSubjects(
  params: Omit<ListSubjectsParams, 'page' | 'page_size'> = {},
): Promise<SubjectDto[]> {
  const subjects: SubjectDto[] = []
  for (let page = 1; ; page += 1) {
    const response = await listSubjects({ ...params, page, page_size: 100 })
    subjects.push(...response.results)
    if (!response.next) return subjects
  }
}

export function createSubject(payload: SubjectInput): Promise<SubjectDto> {
  return apiFetch<SubjectDto>('/subjects/', {
    method: 'POST',
    body: payload,
  })
}

export function updateSubject(
  id: string,
  payload: Partial<Pick<SubjectInput, 'name' | 'coefficient' | 'teacher'>>,
): Promise<SubjectDto> {
  return apiFetch<SubjectDto>(`/subjects/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteSubject(id: string): Promise<void> {
  return apiFetch<void>(`/subjects/${id}/`, {
    method: 'DELETE',
  })
}

export function bulkCreateSubjects(payload: BulkSubjectsInput): Promise<BulkSubjectsResponse> {
  return apiFetch<BulkSubjectsResponse>('/subjects/bulk/', {
    method: 'POST',
    body: payload,
  })
}
