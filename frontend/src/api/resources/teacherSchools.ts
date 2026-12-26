import { apiFetch } from '../client'
import type { TeacherSchoolsResponseDto } from '../types/teacherSchools'

export function listTeacherSchools(): Promise<TeacherSchoolsResponseDto> {
  return apiFetch<TeacherSchoolsResponseDto>('/teacher/schools/')
}

export function answerTeacherSchoolRequest(id: string, accept: boolean): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(
    `/teacher/school-requests/${id}/${accept ? 'accept' : 'refuse'}/`,
    { method: 'POST' },
  )
}
