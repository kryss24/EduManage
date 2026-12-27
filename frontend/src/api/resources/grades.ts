import { apiFetch } from '../client'
import { buildQueryString } from '../pagination'
import type {
  ClassroomGradesSummaryDto,
  GradeGridDto,
  GradeGridSaveInput,
  GradeGridSaveResponseDto,
  GradeRecordsResponseDto,
  GradeWorkflowDetailDto,
  GradeWorkflowListResponseDto,
  GradeWorkflowPublishInput,
  GradeWorkflowReturnInput,
  GradeWorkflowStatus,
  GradeWorkflowTargetInput,
  StudentGradesResponseDto,
  SubjectStatusesResponseDto,
} from '../types/grades'

export interface ListSubjectStatusesParams {
  classroom?: string
  sequence?: string
}

export interface ListGradeRecordsParams {
  page?: number
  page_size?: number
  classroom?: string
  subject?: string
  sequence?: string
  student?: string
  search?: string
  ordering?: 'student__last_name' | '-student__last_name' | 'value' | '-value' | 'subject__name'
}

export interface GetStudentGradesParams {
  academic_year?: string
  sequence?: string
  subject?: string
}

export function listSubjectGradeStatuses(
  params: ListSubjectStatusesParams = {},
): Promise<SubjectStatusesResponseDto> {
  return apiFetch<SubjectStatusesResponseDto>(
    `/grades/subject-statuses/${buildQueryString({ ...params })}`,
  )
}

export function getGradeGrid(subjectId: string, sequenceId: string): Promise<GradeGridDto> {
  return apiFetch<GradeGridDto>(
    `/grades/grid/${buildQueryString({ subject: subjectId, sequence: sequenceId })}`,
  )
}

export function saveGradeGrid(
  payload: GradeGridSaveInput,
  idempotencyKey?: string,
  /** École de la grille, si ce n'est pas forcément celle qui est ouverte. */
  schoolId?: string,
): Promise<GradeGridSaveResponseDto> {
  return apiFetch<GradeGridSaveResponseDto>('/grades/grid/', {
    method: 'PUT',
    body: payload,
    schoolId,
    headers: {
      // Des notes gardées sur l'appareil partent aussi quand l'espace parent est ouvert
      'X-Space': 'TEACHER',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
  })
}

export function listGradeRecords(
  params: ListGradeRecordsParams = {},
): Promise<GradeRecordsResponseDto> {
  return apiFetch<GradeRecordsResponseDto>(
    `/grades/records/${buildQueryString({ ...params })}`,
  )
}

export function getStudentGrades(
  studentId: string,
  params: GetStudentGradesParams = {},
): Promise<StudentGradesResponseDto> {
  return apiFetch<StudentGradesResponseDto>(
    `/students/${studentId}/grades/${buildQueryString({ ...params })}`,
  )
}

export function getClassroomGradesSummary(
  classroomId: string,
  sequenceId?: string,
): Promise<ClassroomGradesSummaryDto> {
  return apiFetch<ClassroomGradesSummaryDto>(
    `/classrooms/${classroomId}/grades-summary/${buildQueryString({ sequence: sequenceId })}`,
  )
}

export interface ListGradeWorkflowsParams {
  classroom?: string
  sequence?: string
  status?: GradeWorkflowStatus
}

export function listGradeWorkflows(
  params: ListGradeWorkflowsParams = {},
): Promise<GradeWorkflowListResponseDto> {
  return apiFetch<GradeWorkflowListResponseDto>(
    `/grades/workflow/${buildQueryString({ ...params })}`,
  )
}

export function getGradeWorkflowDetail(
  classroomId: string,
  sequenceId: string,
): Promise<GradeWorkflowDetailDto> {
  return apiFetch<GradeWorkflowDetailDto>(
    `/grades/workflow/detail/${buildQueryString({ classroom: classroomId, sequence: sequenceId })}`,
  )
}

export function submitGradeWorkflow(
  payload: GradeWorkflowTargetInput,
): Promise<GradeWorkflowDetailDto> {
  return apiFetch<GradeWorkflowDetailDto>('/grades/workflow/submit/', {
    method: 'POST',
    body: payload,
  })
}

export function validateGradeWorkflow(
  payload: GradeWorkflowTargetInput,
): Promise<GradeWorkflowDetailDto> {
  return apiFetch<GradeWorkflowDetailDto>('/grades/workflow/validate/', {
    method: 'POST',
    body: payload,
  })
}

export function returnGradeWorkflow(
  payload: GradeWorkflowReturnInput,
): Promise<GradeWorkflowDetailDto> {
  return apiFetch<GradeWorkflowDetailDto>('/grades/workflow/return/', {
    method: 'POST',
    body: payload,
  })
}

export function publishGradeWorkflow(
  payload: GradeWorkflowPublishInput,
): Promise<GradeWorkflowDetailDto> {
  return apiFetch<GradeWorkflowDetailDto>('/grades/workflow/publish/', {
    method: 'POST',
    body: payload,
  })
}
