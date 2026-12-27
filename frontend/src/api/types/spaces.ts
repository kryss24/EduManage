import type { SpaceRole } from '../../types/auth'

export interface SpaceRequestDto {
  id: string
  /** Espace concerné : l'école l'a indiqué comme parent, ou inscrit comme enseignant. */
  role: SpaceRole
  school_name: string
  /** Prénom et initiale des élèves ; vide pour une demande d'enseignant. */
  student_names: string[]
  created_at: string
}

/** `null` : ce compte n'a pas cet espace. */
export interface SpacesResponseDto {
  parent: {
    children: { student_id: string; first_name: string; classroom_name: string }[]
    unread_count: number
  } | null
  teacher: { schools: string[] } | null
  requests: SpaceRequestDto[]
}
