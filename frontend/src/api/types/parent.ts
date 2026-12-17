import type { SequenceEvolutionPointDto } from './grades'
import type { StudentTuitionStatus } from './payments'

export interface ParentChildDto {
  student_id: string
  matricule: string
  first_name: string
  last_name: string
  classroom: string
  classroom_name: string
  academic_year: string
  academic_year_label: string
  fr_teacher_name: string | null
  en_teacher_name: string | null
}

export interface ParentSequenceOptionDto {
  id: string
  number: number
  trimester: number
  is_published: boolean
}

export interface ParentOverviewGradeDto {
  subject_id: string
  subject_name: string
  coefficient: number
  value: number
  appreciation: string | null
}

export interface ParentTuitionSummaryDto {
  overall_status: StudentTuitionStatus
  total_due: number
  total_paid: number
  total_remaining: number
  next_installment: {
    label: string
    due_date: string
    remaining_amount: number
  } | null
}

export interface ParentChildOverviewDto {
  child: ParentChildDto
  sequences: ParentSequenceOptionDto[]
  selected_sequence: ParentSequenceOptionDto | null
  overall_average: number | null
  rank: number | null
  class_size: number
  appreciation: string | null
  recent_grades: ParentOverviewGradeDto[]
  evolution: SequenceEvolutionPointDto[]
  tuition_summary: ParentTuitionSummaryDto
}

export interface ParentResultSubjectDto {
  subject_id: string
  subject_name: string
  coefficient: number
  teacher_name: string
  value: number | null
  class_average: number | null
  appreciation: string | null
}

export interface ParentChildResultsDto {
  child: ParentChildDto
  sequences: ParentSequenceOptionDto[]
  selected_sequence: ParentSequenceOptionDto | null
  is_published: boolean
  overall_average: number | null
  rank: number | null
  class_size: number
  appreciation: string | null
  can_download_report_card: boolean
  subjects: ParentResultSubjectDto[]
}

export type ParentSupportStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'

export interface ParentSupportMessageDto {
  id: string
  student: string | null
  student_name: string | null
  subject: string
  description: string
  status: ParentSupportStatus
  school_reply: string | null
  created_at: string
  updated_at: string
}

export interface ParentSupportCreateInput {
  student?: string | null
  subject: string
  description: string
}

export type ParentNotificationCategory = 'GRADES' | 'PAYMENT' | 'GENERAL'

export interface ParentNotificationDto {
  id: string
  title: string
  message: string
  category: ParentNotificationCategory
  is_read: boolean
  student_id: string | null
  created_at: string
}

export interface ParentNotificationsResponseDto {
  unread_count: number
  results: ParentNotificationDto[]
}

export interface ParentProfileDto {
  id: string
  first_name: string
  last_name: string
  email: string
  phone: string
  children_count: number
}

export interface ParentProfileUpdateInput {
  first_name: string
  last_name: string
  phone: string
}
