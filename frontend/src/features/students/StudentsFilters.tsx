import type { Dispatch, SetStateAction } from 'react'
import type { ClassroomDto, AcademicYearDto } from '../../api/generated/schema'
import { Card, CardContent, Input, ActionIcon } from '../../components/ui'

interface StudentsFiltersProps {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  classroomFilter: string
  setClassroomFilter: Dispatch<SetStateAction<string>>
  classrooms: ClassroomDto[]
  effectiveYearId: string
  setYearFilter: Dispatch<SetStateAction<string>>
  years: AcademicYearDto[]
  totalCount: number
}

export function StudentsFilters({
  search,
  setSearch,
  setPage,
  classroomFilter,
  setClassroomFilter,
  classrooms,
  effectiveYearId,
  setYearFilter,
  years,
  totalCount,
}: StudentsFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <Input
              aria-label="Rechercher un élève"
              leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
              placeholder="Nom, prénom, matricule ou téléphone du tuteur..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <select
            aria-label="Filtrer par classe"
            value={classroomFilter}
            onChange={(e) => {
              setClassroomFilter(e.target.value)
              setPage(1)
            }}
            className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Toutes les classes</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrer par année scolaire"
            value={effectiveYearId}
            onChange={(e) => {
              setYearFilter(e.target.value)
              setClassroomFilter('')
              setPage(1)
            }}
            className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Année active</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.label} {y.is_active ? '(active)' : ''}
              </option>
            ))}
          </select>

          <p className="text-sm text-[var(--color-text-muted)]">
            {totalCount} résultat{totalCount > 1 ? 's' : ''}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
