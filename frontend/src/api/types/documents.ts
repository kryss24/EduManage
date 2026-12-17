export type ReportCardExportJobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED'

export interface ReportCardExportJobDto {
  job_id: string
  classroom: string
  classroom_name: string
  sequence: string
  sequence_number: number
  status: ReportCardExportJobStatus
  progress: number
  total_students: number
  processed_students: number
  filename: string | null
  download_url: string | null
  error: string | null
}
