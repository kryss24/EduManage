import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse, type PaginationParams } from '../pagination'
import type { SchoolCreateInput, SchoolDto, SchoolInput, SchoolPlan } from '../types/schoolsUsers'

export interface ListSchoolsParams extends PaginationParams {
  search?: string
  is_active?: boolean
  plan?: SchoolPlan
  ordering?: 'name' | '-name' | 'city' | '-city' | 'created_at' | '-created_at'
}

export function listSchools(params: ListSchoolsParams = {}): Promise<PaginatedResponse<SchoolDto>> {
  return apiFetch<PaginatedResponse<SchoolDto>>(`/schools/${buildQueryString({ ...params })}`)
}

export function getSchool(id: string): Promise<SchoolDto> {
  return apiFetch<SchoolDto>(`/schools/${id}/`)
}

export function createSchool(payload: SchoolCreateInput): Promise<SchoolDto> {
  return apiFetch<SchoolDto>('/schools/', {
    method: 'POST',
    body: payload,
  })
}

export function updateSchool(id: string, payload: Partial<SchoolInput>): Promise<SchoolDto> {
  return apiFetch<SchoolDto>(`/schools/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function activateSchool(id: string): Promise<SchoolDto> {
  return apiFetch<SchoolDto>(`/schools/${id}/activate/`, {
    method: 'POST',
  })
}

export function deactivateSchool(id: string): Promise<SchoolDto> {
  return apiFetch<SchoolDto>(`/schools/${id}/deactivate/`, {
    method: 'POST',
  })
}
