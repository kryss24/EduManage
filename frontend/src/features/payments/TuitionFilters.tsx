import type { Dispatch, SetStateAction } from 'react'
import type { StudentTuitionStatus, PaymentStudentsResponseDto } from '../../api/types/payments'
import { Card, CardContent, Input } from '../../components/ui'

interface TuitionFiltersProps {
  effectiveYearId: string
  setYearId: Dispatch<SetStateAction<string>>
  setClassroomId: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  studentsData: PaymentStudentsResponseDto | undefined
  classroomId: string
  setSelectedStudentId: Dispatch<SetStateAction<string>>
  statusFilter: '' | StudentTuitionStatus
  setStatusFilter: Dispatch<SetStateAction<'' | StudentTuitionStatus>>
  search: string
  setSearch: Dispatch<SetStateAction<string>>
}

export function TuitionFilters({
  effectiveYearId,
  setYearId,
  setClassroomId,
  setPage,
  studentsData,
  classroomId,
  setSelectedStudentId,
  statusFilter,
  setStatusFilter,
  search,
  setSearch,
}: TuitionFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label
            htmlFor="tuitions-filter-year"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Année scolaire
          </label>
          <select
            id="tuitions-filter-year"
            value={effectiveYearId}
            onChange={(e) => {
              setYearId(e.target.value)
              setClassroomId('')
              setPage(1)
            }}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            {(studentsData?.available_years ?? []).map((y) => (
              <option key={y.id} value={y.id}>
                {y.label} {y.is_archived ? '(archivée)' : y.is_active ? '(active)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="tuitions-filter-classroom"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Classe
          </label>
          <select
            id="tuitions-filter-classroom"
            value={classroomId}
            onChange={(e) => {
              setClassroomId(e.target.value)
              setSelectedStudentId('')
              setPage(1)
            }}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Toutes les classes</option>
            {(studentsData?.classrooms ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="tuitions-filter-status"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            État de pension
          </label>
          <select
            id="tuitions-filter-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | StudentTuitionStatus)
              setSelectedStudentId('')
              setPage(1)
            }}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Tous les statuts</option>
            <option value="OVERDUE">En retard</option>
            <option value="PARTIAL">Partiel</option>
            <option value="PENDING">À échoir</option>
            <option value="PAID">Payé</option>
            <option value="UNCONFIGURED">Non configurée</option>
          </select>
        </div>

        <Input
          label="Rechercher un élève"
          placeholder="Nom, prénom, matricule..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setSelectedStudentId('')
            setPage(1)
          }}
        />
      </CardContent>
    </Card>
  )
}
