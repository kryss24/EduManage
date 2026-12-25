import { useState } from 'react'

/** Filtres de la liste des impayés. */
export function useUnpaidFilters() {
  const [yearId, setYearId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [installmentLabel, setInstallmentLabel] = useState('')
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  return {
    yearId,
    classroomId,
    installmentLabel,
    overdueOnly,
    search,
    page,
    setYearId,
    setClassroomId,
    setPage,
    setInstallmentLabel,
    setSearch,
    setOverdueOnly,
  }
}

export type UnpaidFilters = ReturnType<typeof useUnpaidFilters>
