import { apiDownload, apiFetch } from '../client'
import { buildQueryString, type PaginatedResponse } from '../pagination'
import type {
  CancelPaymentInput,
  PaymentEntryType,
  PaymentReceiptDetailDto,
  PaymentRecordStatus,
  PaymentStudentsResponseDto,
  PaymentSummaryDto,
  PaymentTransactionDto,
  RecordPaymentInput,
  StudentTuitionDetailDto,
  StudentTuitionStatus,
} from '../types/payments'

export interface PaymentSummaryParams {
  academic_year?: string
  classroom?: string
}

export interface ListPaymentsParams {
  page?: number
  page_size?: number
  academic_year?: string
  classroom?: string
  student?: string
  status?: PaymentRecordStatus
  entry_type?: PaymentEntryType
  date_from?: string
  date_to?: string
  search?: string
  ordering?: 'paid_at' | '-paid_at' | 'amount' | '-amount'
}

export type LedgerFilterParams = Omit<ListPaymentsParams, 'page' | 'page_size'>

export interface ListStudentTuitionsParams {
  page?: number
  page_size?: number
  academic_year?: string
  classroom?: string
  status?: StudentTuitionStatus
  search?: string
}

export function getPaymentSummary(params: PaymentSummaryParams = {}): Promise<PaymentSummaryDto> {
  return apiFetch<PaymentSummaryDto>(`/payments/summary/${buildQueryString({ ...params })}`)
}

export function listPayments(
  params: ListPaymentsParams = {},
): Promise<PaginatedResponse<PaymentTransactionDto>> {
  return apiFetch<PaginatedResponse<PaymentTransactionDto>>(
    `/payments/${buildQueryString({ ...params })}`,
  )
}

export function listStudentTuitions(
  params: ListStudentTuitionsParams = {},
): Promise<PaymentStudentsResponseDto> {
  return apiFetch<PaymentStudentsResponseDto>(
    `/payments/students/${buildQueryString({ ...params })}`,
  )
}

export function getStudentTuitionStatus(
  studentId: string,
  academicYearId?: string,
  schoolId?: string,
): Promise<StudentTuitionDetailDto> {
  return apiFetch<StudentTuitionDetailDto>(
    `/payments/students/${studentId}/status/${buildQueryString({ academic_year: academicYearId })}`,
    { schoolId },
  )
}

export function getPaymentDetail(
  paymentId: string,
  schoolId?: string,
): Promise<PaymentReceiptDetailDto> {
  return apiFetch<PaymentReceiptDetailDto>(`/payments/${paymentId}/`, { schoolId })
}

export function recordPayment(
  payload: RecordPaymentInput,
  idempotencyKey: string,
): Promise<PaymentTransactionDto> {
  return apiFetch<PaymentTransactionDto>('/payments/', {
    method: 'POST',
    body: payload,
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}

export function cancelPayment(
  paymentId: string,
  payload: CancelPaymentInput,
): Promise<PaymentTransactionDto> {
  return apiFetch<PaymentTransactionDto>(`/payments/${paymentId}/cancel/`, {
    method: 'POST',
    body: payload,
  })
}

/** Mêmes filtres que la liste affichée. */
export function downloadLedgerCsv(
  params: LedgerFilterParams,
): Promise<{ blob: Blob; filename: string }> {
  return apiDownload(`/reports/transactions/export.csv${buildQueryString({ ...params })}`)
}
