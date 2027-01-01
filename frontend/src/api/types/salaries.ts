import type { PaginatedResponse } from '../pagination'
import type { PaidLineDto } from './payroll'
import type { ContractType, LanguageSection } from './teachersSubjects'
import type { PaymentMethod } from './payments'

export type SalaryPaymentStatus = 'PAID' | 'UNPAID'

export interface SalaryPaymentDto {
  id: string
  reference: string
  school: string
  teacher: string
  teacher_name: string
  month: string
  amount: number
  payment_method: PaymentMethod
  note: string
  status: 'VALID' | 'CANCELLED'
  paid_at: string
  recorded_by_name: string
  cancelled_at: string | null
  cancelled_by_name: string | null
  cancellation_reason: string | null
  /** Détail figé au paiement ; aucune ligne pour un simple salaire mensuel */
  lines: PaidLineDto[]
}

export interface TeacherSalarySummaryDto {
  teacher: string
  first_name: string
  last_name: string
  email: string
  language_section: LanguageSection
  is_active: boolean
  monthly_salary: number | null
  contract_type: ContractType
  hourly_rate: number | null
  month_status: SalaryPaymentStatus
  latest_payment: {
    id: string
    reference: string
    month: string
    amount: number
    paid_at: string
    recorded_by_name: string
  } | null
}

export interface TeacherSalariesResponseDto extends PaginatedResponse<TeacherSalarySummaryDto> {
  month: string
  total_monthly_payroll: number
  paid_count: number
  unpaid_count: number
  paid_total_for_month: number
}

export interface PaySalaryInput {
  teacher: string
  month: string
  amount: number
  payment_method: PaymentMethod
  note?: string
}

/** Ce que voit l'enseignant de ses propres versements. */
export type OwnSalaryDto = Pick<
  SalaryPaymentDto,
  | 'id'
  | 'reference'
  | 'month'
  | 'amount'
  | 'payment_method'
  | 'status'
  | 'paid_at'
  | 'cancellation_reason'
  | 'lines'
>

export interface OwnSalariesResponseDto extends PaginatedResponse<OwnSalaryDto> {
  monthly_salary: number | null
}
