import { apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse } from '../pagination'
import type {
  PaySalaryInput,
  SalaryPaymentDto,
  SalaryPaymentStatus,
  TeacherSalariesResponseDto,
} from '../types/salaries'

export interface ListTeacherSalariesParams {
  month?: string
  status?: SalaryPaymentStatus
  search?: string
  page?: number
  page_size?: number
}

export interface ListSalaryPaymentsParams {
  teacher?: string
  month?: string
  page?: number
  page_size?: number
}

export function listTeacherSalaries(
  params: ListTeacherSalariesParams = {},
): Promise<TeacherSalariesResponseDto> {
  return apiFetch<TeacherSalariesResponseDto>(
    `/salaries/teachers/${buildQueryString({ ...params })}`,
  )
}

export function listSalaryPayments(
  params: ListSalaryPaymentsParams = {},
): Promise<PaginatedResponse<SalaryPaymentDto>> {
  return apiFetch<PaginatedResponse<SalaryPaymentDto>>(
    `/salaries/payments/${buildQueryString({ ...params })}`,
  )
}

export function payTeacherSalary(
  payload: PaySalaryInput,
  idempotencyKey: string,
): Promise<SalaryPaymentDto> {
  return apiFetch<SalaryPaymentDto>('/salaries/payments/', {
    method: 'POST',
    body: payload,
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}

/** Direction seulement : le versement reste visible, avec le motif. */
export function cancelSalaryPayment(id: string, reason: string): Promise<SalaryPaymentDto> {
  return apiFetch<SalaryPaymentDto>(`/salaries/payments/${id}/cancel/`, {
    method: 'POST',
    body: { reason },
  })
}
