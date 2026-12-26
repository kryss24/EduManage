/** À qui est le tour, jusqu'à l'accord des deux parties. */
export type SupportStatus = 'WAITING_SCHOOL' | 'WAITING_PARENT' | 'RESOLVED'

export interface SupportRequestDto {
  id: string
  student: string | null
  student_name: string | null
  subject: string
  status: SupportStatus
  parent_satisfied_at: string | null
  school_satisfied_at: string | null
  /** Début du dernier message. */
  last_message: string
  created_at: string
  updated_at: string
  /** Seulement pour le parent, qui peut écrire à plusieurs écoles. */
  school?: string
  school_name?: string
  /** Seulement pour la direction. */
  parent?: string
  parent_name?: string
  parent_phone?: string
}

export interface SupportMessageDto {
  id: string
  from_school: boolean
  body: string
  created_at: string
  /** Seulement pour la direction. */
  author_name?: string
}

export interface SupportThreadDto extends SupportRequestDto {
  messages: SupportMessageDto[]
}

export interface SupportCreateInput {
  /** Obligatoire sans élève quand le parent a plusieurs écoles. */
  school?: string
  student?: string | null
  subject: string
  description: string
}

export interface SupportMessageInput {
  body: string
  resolved: boolean
}

export interface SupportListParams {
  status?: SupportStatus
  search?: string
  page?: number
}
