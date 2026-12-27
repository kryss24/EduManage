import type { Post, SpaceRole } from '../../types/auth'

export interface SpaceRequestDto {
  id: string
  /** Rôle proposé : parent d'un élève, enseignant, caisse ou direction. */
  role: SpaceRole
  school_name: string
  /** Prénom et initiale des élèves ; vide pour un poste. */
  student_names: string[]
  created_at: string
}

export interface PostSummaryDto extends Post {
  /** Classes de l'enseignant pour l'année active ; vide pour un autre rôle. */
  classrooms: string[]
  /** Notes manquantes de l'enseignant pour la séquence en cours. */
  grades_to_enter: number
}

export interface SpacesResponseDto {
  /** `null` : ce compte n'est parent d'aucun élève. */
  parent: {
    children: { student_id: string; first_name: string; classroom_name: string }[]
    unread_count: number
  } | null
  posts: PostSummaryDto[]
  requests: SpaceRequestDto[]
}
