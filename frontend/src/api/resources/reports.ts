import { apiDownload, apiFetch } from '../client'
import { buildQueryString } from '../pagination'
import type { BalanceReportDto, RecoveryReportDto, UnpaidReportResponseDto } from '../types/reports'

export interface UnpaidReportParams {
  academic_year?: string
  classroom?: string
  installment_label?: string
  overdue_only?: boolean
  search?: string
  page?: number
  page_size?: number
}

export function getRecoveryReport(academicYearId?: string): Promise<RecoveryReportDto> {
  return apiFetch<RecoveryReportDto>(
    `/reports/recovery/${buildQueryString({ academic_year: academicYearId })}`,
  )
}

export function listUnpaidReport(
  params: UnpaidReportParams = {},
): Promise<UnpaidReportResponseDto> {
  return apiFetch<UnpaidReportResponseDto>(
    `/reports/unpaid/${buildQueryString({ ...params })}`,
  )
}

export function downloadUnpaidReportCsv(
  params: Omit<UnpaidReportParams, 'page' | 'page_size'> = {},
): Promise<{ blob: Blob; filename: string }> {
  return apiDownload(`/reports/unpaid/export.csv${buildQueryString({ ...params })}`)
}

export interface BalanceReportParams {
  date_from?: string
  date_to?: string
}

export function getBalanceReport(params: BalanceReportParams = {}): Promise<BalanceReportDto> {
  return apiFetch<BalanceReportDto>(`/reports/balance/${buildQueryString({ ...params })}`)
}
