export interface FeeInstallmentInput {
  label: string
  amount: number
  due_date: string
}

export interface FeeInstallmentDto {
  id: string
  order: number
  label: string
  amount: number
  due_date: string
}

export interface FeeConfigDto {
  id: string
  school: string
  academic_year: string
  academic_year_label: string
  is_year_archived: boolean
  classroom: string
  classroom_name: string
  level_name: string
  total_amount: number
  installments: FeeInstallmentDto[]
  created_at: string
  updated_at: string
}

export interface FeeYearSummaryDto {
  id: string
  label: string
  is_active: boolean
  is_archived: boolean
}

export interface FeeClassroomOverviewDto {
  classroom: string
  classroom_name: string
  level_name: string
  level_order: number
  students_count: number
  is_configured: boolean
  config: FeeConfigDto | null
}

export interface FeeOverviewDto {
  academic_year: string | null
  available_years: FeeYearSummaryDto[]
  classrooms: FeeClassroomOverviewDto[]
}

export interface FeeConfigUpsertInput {
  total_amount: number
  installments: FeeInstallmentInput[]
}

export interface FeeConfigCreateInput extends FeeConfigUpsertInput {
  classroom: string
}

export interface FeeCopyInput {
  source_classroom: string
  target_classrooms: string[]
  overwrite?: boolean
}

export interface FeeCopyResponseDto {
  copied_count: number
  configs: FeeConfigDto[]
}
