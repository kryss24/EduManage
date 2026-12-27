import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse, type PaginationParams } from '../pagination'
import type {
  CreateSchoolUserInput,
  CreateSchoolUserResponse,
  ManageableUserRole,
  MessageDetailResponse,
  SchoolUserDto,
  UpdateSchoolUserInput,
} from '../types/schoolsUsers'

export interface ListUsersParams extends PaginationParams {
  role?: ManageableUserRole
  is_active?: boolean
  search?: string
  ordering?:
    | 'last_name'
    | '-last_name'
    | 'first_name'
    | '-first_name'
    | 'role'
    | '-role'
    | 'is_active'
    | '-is_active'
    | 'date_joined'
    | '-date_joined'
}

export function listUsers(params: ListUsersParams = {}): Promise<PaginatedResponse<SchoolUserDto>> {
  return apiFetch<PaginatedResponse<SchoolUserDto>>(`/users/${buildQueryString({ ...params })}`)
}

export function createUser(payload: CreateSchoolUserInput): Promise<CreateSchoolUserResponse> {
  return apiFetch<CreateSchoolUserResponse>('/users/', {
    method: 'POST',
    body: payload,
  })
}

export function updateUser(id: string, payload: UpdateSchoolUserInput): Promise<SchoolUserDto> {
  return apiFetch<SchoolUserDto>(`/users/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function activateUser(id: string): Promise<SchoolUserDto> {
  return apiFetch<SchoolUserDto>(`/users/${id}/activate/`, {
    method: 'POST',
  })
}

export function deactivateUser(id: string): Promise<SchoolUserDto> {
  return apiFetch<SchoolUserDto>(`/users/${id}/deactivate/`, {
    method: 'POST',
  })
}

export function setUserRoleActive(
  id: string,
  role: ManageableUserRole,
  active: boolean,
): Promise<SchoolUserDto> {
  const action = active ? 'activate' : 'deactivate'
  return apiFetch<SchoolUserDto>(`/users/${id}/roles/${role}/${action}/`, { method: 'POST' })
}

export function resetUserPassword(id: string): Promise<MessageDetailResponse> {
  return apiFetch<MessageDetailResponse>(`/users/${id}/reset-password/`, {
    method: 'POST',
  })
}
