export type SchoolNoticeStatus = 'PENDING' | 'PUBLISHED' | 'REJECTED'

/** Mot adressé aux parents (docs/api-contracts/school-notices.md). */
export interface SchoolNoticeDto {
  id: string
  message: string
  /** `null` : toute l'école */
  classroom: string | null
  classroom_name: string | null
  /** Renseigné : seuls les parents de cet élève le reçoivent */
  student: string | null
  student_name: string | null
  /** Dernier jour d'affichage (AAAA-MM-JJ) ; `null` : sans limite */
  visible_until: string | null
  is_expired: boolean
  status: SchoolNoticeStatus
  /** Enseignant auteur ; `null` : la direction */
  author_name: string | null
  /** Motif du refus ; jamais envoyé aux parents */
  rejection_reason: string | null
  /** Parents destinataires qui ont un compte ; `null` pour un parent */
  recipients_count: number | null
  created_at: string
  updated_at: string
  published_at: string | null
}

export interface SchoolNoticeInput {
  message: string
  classroom: string | null
  student: string | null
  visible_until: string | null
}
