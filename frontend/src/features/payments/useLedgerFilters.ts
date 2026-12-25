import { useState } from 'react'
import type { PaymentRecordStatus, PaymentEntryType } from '../../api/types/payments'

/** Filtres du journal des encaissements. */
export function useLedgerFilters() {
  const [yearId, setYearId] = useState('')
  const [classroomId, setClassroomId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | PaymentRecordStatus>('')
  const [entryTypeFilter, setEntryTypeFilter] = useState<'' | PaymentEntryType>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  return {
    yearId,
    classroomId,
    page,
    statusFilter,
    entryTypeFilter,
    dateFrom,
    dateTo,
    search,
    setSearch,
    setPage,
    setYearId,
    setClassroomId,
    setStatusFilter,
    setEntryTypeFilter,
    setDateFrom,
    setDateTo,
  }
}

export type LedgerFilters = ReturnType<typeof useLedgerFilters>
