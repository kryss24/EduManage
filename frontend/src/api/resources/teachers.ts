import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse, type PaginationParams } from '../pagination'
import type {
  ClassroomTeacherItemDto,
  ClassroomTeachersResponse,
  LanguageSection,
  TeacherCreateInput,
  TeacherDetailDto,
  TeacherDto,
  TeacherUpdateInput,
} from '../types/teachersSubjects'

export interface ListTeachersParams extends PaginationParams {
  classroom?: string
  language_section?: LanguageSection
  is_active?: boolean
  search?: string
  ordering?:
    | 'last_name'
    | '-last_name'
    | 'first_name'
    | '-first_name'
    | 'language_section'
    | '-language_section'
}

export function listTeachers(
  params: ListTeachersParams = {},
): Promise<PaginatedResponse<TeacherDto>> {
  return apiFetch<PaginatedResponse<TeacherDto>>(`/teachers/${buildQueryString({ ...params })}`)
}

export function getTeacher(id: string): Promise<TeacherDetailDto> {
  return apiFetch<TeacherDetailDto>(`/teachers/${id}/`)
}

export function createTeacher(payload: TeacherCreateInput): Promise<TeacherDto> {
  return apiFetch<TeacherDto>('/teachers/', {
    method: 'POST',
    body: payload,
  })
}

export function updateTeacher(id: string, payload: TeacherUpdateInput): Promise<TeacherDto> {
  return apiFetch<TeacherDto>(`/teachers/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteTeacher(id: string): Promise<void> {
  return apiFetch<void>(`/teachers/${id}/`, {
    method: 'DELETE',
  })
}

export function getClassroomTeachers(classroomId: string): Promise<ClassroomTeachersResponse> {
  return apiFetch<ClassroomTeachersResponse>(`/classrooms/${classroomId}/teachers/`)
}

export function assignClassroomTeacher(
  classroomId: string,
  teacherId: string,
): Promise<ClassroomTeacherItemDto> {
  return apiFetch<ClassroomTeacherItemDto>(`/classrooms/${classroomId}/teachers/`, {
    method: 'POST',
    body: { teacher: teacherId },
  })
}

export function unassignClassroomTeacher(classroomId: string, assignmentId: string): Promise<void> {
  return apiFetch<void>(`/classrooms/${classroomId}/teachers/${assignmentId}/`, {
    method: 'DELETE',
  })
}
