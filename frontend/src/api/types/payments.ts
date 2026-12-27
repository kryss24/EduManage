import type { PaginatedResponse } from '../pagination'
import type { FeeYearSummaryDto } from './fees'

export type PaymentMethod = 'CASH' | 'MOBILE_MONEY' | 'BANK_TRANSFER' | 'CHECK'

export type PaymentRecordStatus = 'VALID' | 'CANCELLED'

export type PaymentEntryType = 'INCOME' | 'EXPENSE'

export type InstallmentPaymentStatus = 'PAID' | 'PARTIAL' | 'OVERDUE' | 'PENDING'

export type StudentTuitionStatus = 'PAID' | 'PARTIAL' | 'OVERDUE' | 'PENDING' | 'UNCONFIGURED'

export interface PaymentClassroomOptionDto {
  id: string
  name: string
  level_name: string
  academic_year: string
}

export interface PaymentTransactionDto {
  id: string
  receipt_number: string
  entry_type?: PaymentEntryType
  school: string
  academic_year: string
  academic_year_label: string
  student: string
  student_matricule: string
  student_name: string
  classroom: string
  classroom_name: string
  installment: string
  installment_label: string
  amount: number
  payment_method: PaymentMethod
  note: string
  status: PaymentRecordStatus
  paid_at: string
  recorded_by_name: string
  cancelled_at: string | null
  cancelled_by_name: string | null
  cancellation_reason: string | null
}

export interface PaymentReceiptDetailDto extends PaymentTransactionDto {
  school_name: string
  school_city: string
  school_timezone: string
  /** Coordonnées et mention choisies dans Paramètres */
  school_address?: string
  school_phone?: string
  receipt_footer?: string
}

export interface PaymentInstallmentStatusDto {
  id: string
  order: number
  label: string
  due_date: string
  amount: number
  paid_amount: number
  remaining_amount: number
  status: InstallmentPaymentStatus
}

export interface StudentTuitionDetailDto {
  student: string
  matricule: string
  first_name: string
  last_name: string
  classroom: string
  classroom_name: string
  academic_year: string
  academic_year_label: string
  is_year_archived: boolean
  school_name: string
  school_timezone: string
  reference_date: string
  has_fee_config: boolean
  total_due: number
  total_paid: number
  total_remaining: number
  overall_status: StudentTuitionStatus
  installments: PaymentInstallmentStatusDto[]
  payments: PaymentTransactionDto[]
  /** Poste de caisse ouvert, et l'élève est l'enfant de la personne : la direction encaisse. */
  reserved_to_direction?: boolean
}

export interface StudentTuitionSummaryDto {
  student: string
  matricule: string
  first_name: string
  last_name: string
  classroom: string
  classroom_name: string
  has_fee_config: boolean
  total_due: number
  total_paid: number
  total_remaining: number
  overall_status: StudentTuitionStatus
  overdue_installments_count: number
}

export interface PaymentStudentsResponseDto extends PaginatedResponse<StudentTuitionSummaryDto> {
  academic_year: string | null
  available_years: FeeYearSummaryDto[]
  classrooms: PaymentClassroomOptionDto[]
  reference_date: string
}

export interface PaymentSummaryDto {
  academic_year: string | null
  available_years: FeeYearSummaryDto[]
  classrooms: PaymentClassroomOptionDto[]
  school_timezone: string
  reference_date: string
  today_collected: number
  month_collected: number
  month_expenses?: number
  total_expected: number
  total_collected: number
  total_remaining: number
  collection_rate: number
  active_payments_count: number
  cancelled_payments_count: number
}

export interface RecordPaymentInput {
  student: string
  installment: string
  amount: number
  payment_method: PaymentMethod
  note?: string
}

export interface CancelPaymentInput {
  reason: string
}
