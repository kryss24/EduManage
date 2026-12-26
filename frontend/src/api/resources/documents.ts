import { apiDownload, apiFetch } from '../client'
import { buildQueryString } from '../pagination'
import type { ReportCardExportJobDto } from '../types/documents'

export function downloadPaymentReceiptPdf(
  paymentId: string,
  schoolId?: string,
): Promise<{ blob: Blob; filename: string }> {
  return apiDownload(`/payments/${paymentId}/receipt.pdf`, { schoolId })
}

export function downloadStudentReportCardPdf(
  studentId: string,
  sequenceId: string,
): Promise<{ blob: Blob; filename: string }> {
  return apiDownload(
    `/students/${studentId}/report-card.pdf${buildQueryString({ sequence: sequenceId })}`,
  )
}

export function startClassroomReportCardsExport(
  classroomId: string,
  sequenceId: string,
): Promise<ReportCardExportJobDto> {
  return apiFetch<ReportCardExportJobDto>(
    `/classrooms/${classroomId}/report-cards/export/`,
    {
      method: 'POST',
      body: { sequence: sequenceId },
    },
  )
}

export function getDocumentExportStatus(jobId: string): Promise<ReportCardExportJobDto> {
  return apiFetch<ReportCardExportJobDto>(`/documents/exports/${jobId}/`)
}

export function downloadDocumentExportFile(
  jobId: string,
): Promise<{ blob: Blob; filename: string }> {
  return apiDownload(`/documents/exports/${jobId}/download/`)
}
