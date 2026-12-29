import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse, type PaginationParams } from '../pagination'
import type {
  AttachGuardianInput,
  GuardianInput,
  GuardianOptionDto,
  PhotoUploadResponse,
  StudentCreateInput,
  StudentDetailDto,
  StudentGender,
  StudentGuardianDto,
  StudentListItemDto,
  StudentUpdateInput,
} from '../types/students'

export interface ListStudentsParams extends PaginationParams {
  classroom?: string
  academic_year?: string
  gender?: StudentGender
  search?: string
  ordering?:
    | 'last_name'
    | '-last_name'
    | 'first_name'
    | '-first_name'
    | 'matricule'
    | '-matricule'
    | 'created_at'
    | '-created_at'
}

export interface ListGuardiansParams extends PaginationParams {
  search?: string
}

export function listStudents(
  params: ListStudentsParams = {},
): Promise<PaginatedResponse<StudentListItemDto>> {
  return apiFetch<PaginatedResponse<StudentListItemDto>>(
    `/students/${buildQueryString({ ...params })}`,
  )
}

/** Tous les élèves : une classe peut dépasser une page. */
export async function listAllStudents(
  params: Omit<ListStudentsParams, 'page' | 'page_size'>,
): Promise<StudentListItemDto[]> {
  const students: StudentListItemDto[] = []
  for (let page = 1; ; page += 1) {
    const response = await listStudents({ ...params, page, page_size: 100 })
    students.push(...response.results)
    if (!response.next) return students
  }
}

export function getStudent(id: string): Promise<StudentDetailDto> {
  return apiFetch<StudentDetailDto>(`/students/${id}/`)
}

export function createStudent(payload: StudentCreateInput): Promise<StudentDetailDto> {
  return apiFetch<StudentDetailDto>('/students/', {
    method: 'POST',
    body: payload,
  })
}

export function updateStudent(id: string, payload: StudentUpdateInput): Promise<StudentDetailDto> {
  return apiFetch<StudentDetailDto>(`/students/${id}/`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteStudent(id: string): Promise<void> {
  return apiFetch<void>(`/students/${id}/`, {
    method: 'DELETE',
  })
}

export function uploadStudentPhoto(id: string, file: File): Promise<PhotoUploadResponse> {
  const formData = new FormData()
  formData.append('photo', file)
  return apiFetch<PhotoUploadResponse>(`/students/${id}/photo/`, {
    method: 'POST',
    body: formData,
  })
}

export function deleteStudentPhoto(id: string): Promise<void> {
  return apiFetch<void>(`/students/${id}/photo/`, {
    method: 'DELETE',
  })
}

export function listGuardians(
  params: ListGuardiansParams = {},
): Promise<PaginatedResponse<GuardianOptionDto>> {
  return apiFetch<PaginatedResponse<GuardianOptionDto>>(
    `/guardians/${buildQueryString({ ...params })}`,
  )
}

export function attachStudentGuardian(
  studentId: string,
  payload: AttachGuardianInput,
): Promise<StudentGuardianDto> {
  return apiFetch<StudentGuardianDto>(`/students/${studentId}/guardians/`, {
    method: 'POST',
    body: payload,
  })
}

export function detachStudentGuardian(studentId: string, guardianId: string): Promise<void> {
  return apiFetch<void>(`/students/${studentId}/guardians/${guardianId}/`, {
    method: 'DELETE',
  })
}

/** Corrige la fiche d'un tuteur, pour tous ses enfants dans l'école. */
export function updateGuardian(
  id: string,
  payload: Partial<Omit<GuardianInput, 'guardian_id' | 'relationship'>>,
): Promise<GuardianOptionDto> {
  return apiFetch<GuardianOptionDto>(`/guardians/${id}/`, { method: 'PATCH', body: payload })
}
