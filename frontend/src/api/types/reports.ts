import type { PaginatedResponse } from '../pagination'
import type { FeeYearSummaryDto } from './fees'
import type { StudentTuitionStatus } from './payments'

export interface ClassroomRecoveryDto {
  classroom: string
  classroom_name: string
  level_name: string
  students_count: number
  configured: boolean
  total_expected: number
  total_collected: number
  total_remaining: number
  recovery_rate: number
  overdue_students_count: number
}

export interface RecoveryReportDto {
  academic_year: string | null
  academic_year_label: string | null
  available_years: FeeYearSummaryDto[]
  reference_date: string
  total_expected: number
  total_collected: number
  total_remaining: number
  overall_recovery_rate: number
  classrooms: ClassroomRecoveryDto[]
}

export interface UnpaidStudentReportItemDto {
  student: string
  matricule: string
  student_name: string
  classroom: string
  classroom_name: string
  guardian_phone: string | null
  total_due: number
  total_paid: number
  total_remaining: number
  overdue_amount: number
  overdue_installments_count: number
  oldest_due_date: string | null
  overall_status: StudentTuitionStatus
}

export interface UnpaidReportResponseDto extends PaginatedResponse<UnpaidStudentReportItemDto> {
  academic_year: string | null
  available_installment_labels: string[]
  summary: {
    students_count: number
    total_remaining: number
    total_overdue: number
  }
}
