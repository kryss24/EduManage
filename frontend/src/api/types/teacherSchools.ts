import type { AuthSchool } from '../../types/auth'

/** École où l'enseignant a accepté de travailler. */
export interface TeacherSchoolDto extends AuthSchool {
  city: string
  /** Noms de ses classes de l'année active. */
  classrooms: string[]
}

/** Une école a inscrit l'enseignant ; elle ne lui est ouverte qu'avec son accord. */
export interface TeacherSchoolRequestDto {
  id: string
  school_name: string
  created_at: string
}

export interface TeacherSchoolsResponseDto {
  results: TeacherSchoolDto[]
  requests: TeacherSchoolRequestDto[]
}
