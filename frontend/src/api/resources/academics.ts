import { apiFetch } from '../client'
import type {
  AcademicContextDto,
  AcademicYearDto,
  AcademicYearInput,
  ClassroomCreateInput,
  ClassroomDto,
  ClassroomUpdateInput,
  LevelDto,
  LevelInput,
  SequenceDto,
  SequenceInput,
  SequencePeriodInput,
} from '../generated/schema'
import { buildQueryString, type PaginatedResponse, type PaginationParams } from '../pagination'

export interface ListYearsParams extends PaginationParams {
  is_active?: boolean
  is_archived?: boolean
  search?: string
  ordering?: 'start_date' | '-start_date' | 'label' | '-label'
}

export interface ListSequencesParams extends PaginationParams {
  academic_year?: string
  number?: number
  ordering?: 'number' | '-number' | 'start_date' | '-start_date'
}

export interface ListLevelsParams extends PaginationParams {
  ordering?: 'order' | '-order' | 'name' | '-name'
}

export interface ListClassroomsParams extends PaginationParams {
  academic_year?: string
  level?: string
  search?: string
  ordering?: 'name' | '-name' | 'level__order' | '-level__order'
}

export function getAcademicContext(): Promise<AcademicContextDto> {
  return apiFetch<AcademicContextDto>('/academics/context/')
}

export function listYears(params: ListYearsParams = {}): Promise<PaginatedResponse<AcademicYearDto>> {
  return apiFetch<PaginatedResponse<AcademicYearDto>>(
    `/academics/years/${buildQueryString({ ...params })}`,
  )
}

export function createYear(payload: AcademicYearInput): Promise<AcademicYearDto> {
  return apiFetch<AcademicYearDto>('/academics/years/', {
    method: 'POST',
    body: payload,
  })
}

export function updateYear(
  id: string,
  payload: Partial<AcademicYearInput>,
): Promise<AcademicYearDto> {
  return apiFetch<AcademicYearDto>(`/academics/years/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteYear(id: string): Promise<void> {
  return apiFetch<void>(`/academics/years/${id}/`, {
    method: 'DELETE',
  })
}

export function activateYear(id: string): Promise<AcademicYearDto> {
  return apiFetch<AcademicYearDto>(`/academics/years/${id}/activate/`, {
    method: 'POST',
  })
}

export function archiveYear(id: string): Promise<AcademicYearDto> {
  return apiFetch<AcademicYearDto>(`/academics/years/${id}/archive/`, {
    method: 'POST',
  })
}

export function generateSequences(
  yearId: string,
  periods: SequencePeriodInput[],
): Promise<SequenceDto[]> {
  return apiFetch<SequenceDto[]>(`/academics/years/${yearId}/generate-sequences/`, {
    method: 'POST',
    body: periods,
  })
}

export function listSequences(
  params: ListSequencesParams = {},
): Promise<PaginatedResponse<SequenceDto>> {
  return apiFetch<PaginatedResponse<SequenceDto>>(
    `/academics/sequences/${buildQueryString({ ...params })}`,
  )
}

export function createSequence(payload: SequenceInput): Promise<SequenceDto> {
  return apiFetch<SequenceDto>('/academics/sequences/', {
    method: 'POST',
    body: payload,
  })
}

export function updateSequence(
  id: string,
  payload: Partial<Omit<SequenceInput, 'academic_year'>>,
): Promise<SequenceDto> {
  return apiFetch<SequenceDto>(`/academics/sequences/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteSequence(id: string): Promise<void> {
  return apiFetch<void>(`/academics/sequences/${id}/`, {
    method: 'DELETE',
  })
}

export function listLevels(params: ListLevelsParams = {}): Promise<PaginatedResponse<LevelDto>> {
  return apiFetch<PaginatedResponse<LevelDto>>(
    `/academics/levels/${buildQueryString({ ...params })}`,
  )
}

export function createLevel(payload: LevelInput): Promise<LevelDto> {
  return apiFetch<LevelDto>('/academics/levels/', {
    method: 'POST',
    body: payload,
  })
}

export function updateLevel(id: string, payload: Partial<LevelInput>): Promise<LevelDto> {
  return apiFetch<LevelDto>(`/academics/levels/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteLevel(id: string): Promise<void> {
  return apiFetch<void>(`/academics/levels/${id}/`, {
    method: 'DELETE',
  })
}

export function listClassrooms(
  params: ListClassroomsParams = {},
): Promise<PaginatedResponse<ClassroomDto>> {
  return apiFetch<PaginatedResponse<ClassroomDto>>(
    `/academics/classrooms/${buildQueryString({ ...params })}`,
  )
}

export function getClassroom(id: string): Promise<ClassroomDto> {
  return apiFetch<ClassroomDto>(`/academics/classrooms/${id}/`)
}

export function createClassroom(payload: ClassroomCreateInput): Promise<ClassroomDto> {
  return apiFetch<ClassroomDto>('/academics/classrooms/', {
    method: 'POST',
    body: payload,
  })
}

export function updateClassroom(
  id: string,
  payload: ClassroomUpdateInput,
): Promise<ClassroomDto> {
  return apiFetch<ClassroomDto>(`/academics/classrooms/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteClassroom(id: string): Promise<void> {
  return apiFetch<void>(`/academics/classrooms/${id}/`, {
    method: 'DELETE',
  })
}
