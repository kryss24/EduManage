import { useState } from 'react'

interface GradesFiltersParams {
  searchParams: URLSearchParams
}

/** Filtres communs aux onglets de l’espace notes. */
export function useGradesFilters({ searchParams }: GradesFiltersParams) {
  const [classroomId, setClassroomId] = useState(searchParams.get('classroom') ?? '')
  const [sequenceId, setSequenceId] = useState(searchParams.get('sequence') ?? '')
  const [subjectId, setSubjectId] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  return {
    sequenceId,
    classroomId,
    page,
    subjectId,
    search,
    setClassroomId,
    setSubjectId,
    setPage,
    setSequenceId,
    setSearch,
  }
}

export type GradesFilters = ReturnType<typeof useGradesFilters>
