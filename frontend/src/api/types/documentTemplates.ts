export type DocumentKind = 'report_card' | 'student_card' | 'honor_roll'
export type TemplateSide = 'front' | 'back'

export type ZoneKey =
  | 'student_name'
  | 'matricule'
  | 'classroom'
  | 'birth_date'
  | 'photo'
  | 'qr_code'
  | 'marks'
  | 'average'
  | 'rank'
  | 'appreciation'
  | 'absence_hours'
  | 'unjustified_hours'
  | 'late_count'
  | 'school_name'
  | 'school_contact'
  | 'logo'
  | 'year'
  | 'period'
  | 'issued_on'
  | 'head_signature'
  | 'teacher_signature'
  | 'mask'

export type MarkColumnKey =
  | 'subject'
  | 'teacher'
  | 'value'
  | 'coefficient'
  | 'points'
  | 'class_average'
  | 'appreciation'

export interface MarkColumn {
  key: MarkColumnKey
  width: number
}

/** Une information et son emplacement, en millimètres depuis le coin en haut à gauche. */
export interface ZoneDto {
  key: ZoneKey
  side: TemplateSide
  x: number
  y: number
  width: number
  height: number
  /** En points */
  size: number
  bold: boolean
  align: 'left' | 'center' | 'right'
  color: string
  /** Couleur qui efface ce qui est imprimé sous la zone ; `null` : rien n'est effacé. */
  cover: string | null
  /** Tableau des notes seulement */
  columns?: MarkColumn[]
  header?: boolean
  borders?: boolean
  row_height?: number
}

export interface DocumentTemplateDto {
  id: string
  kind: DocumentKind
  name: string
  width: number
  height: number
  pages: { side: TemplateSide; url: string }[]
  zones: ZoneDto[]
  missing_zones: ZoneKey[]
  is_used: boolean
  /** Le brouillon a changé depuis la mise en service. */
  has_unused_changes: boolean
  created_at: string
}

export interface CardsPrintInput {
  classroom: string
  /** Absent : toute la classe */
  students?: string[]
  both_sides: boolean
  per_page: 10 | 8
  crop_marks: boolean
}
