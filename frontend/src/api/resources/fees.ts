import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse } from '../pagination'
import type {
  FeeConfigCreateInput,
  FeeConfigDto,
  FeeConfigUpsertInput,
  FeeCopyInput,
  FeeCopyResponseDto,
  FeeOverviewDto,
} from '../types/fees'

export interface ListFeeConfigsParams {
  page?: number
  page_size?: number
  academic_year?: string
  classroom?: string
  search?: string
  ordering?: 'classroom_name' | '-classroom_name' | 'total_amount' | '-total_amount'
}

export function getFeesOverview(academicYearId?: string): Promise<FeeOverviewDto> {
  return apiFetch<FeeOverviewDto>(
    `/fees/overview/${buildQueryString({ academic_year: academicYearId })}`,
  )
}

export function listFeeConfigs(
  params: ListFeeConfigsParams = {},
): Promise<PaginatedResponse<FeeConfigDto>> {
  return apiFetch<PaginatedResponse<FeeConfigDto>>(
    `/fees/configs/${buildQueryString({ ...params })}`,
  )
}

export function upsertClassroomFeeConfig(
  classroomId: string,
  payload: FeeConfigUpsertInput,
): Promise<FeeConfigDto> {
  return apiFetch<FeeConfigDto>(`/fees/classrooms/${classroomId}/config/`, {
    method: 'PUT',
    body: payload,
  })
}

export function createFeeConfig(payload: FeeConfigCreateInput): Promise<FeeConfigDto> {
  return apiFetch<FeeConfigDto>('/fees/configs/', {
    method: 'POST',
    body: payload,
  })
}

export function copyFeeConfigs(payload: FeeCopyInput): Promise<FeeCopyResponseDto> {
  return apiFetch<FeeCopyResponseDto>('/fees/copy/', {
    method: 'POST',
    body: payload,
  })
}

export function deleteFeeConfig(configId: string): Promise<void> {
  return apiFetch<void>(`/fees/configs/${configId}/`, {
    method: 'DELETE',
  })
}
