import type { Dispatch, SetStateAction } from 'react'
import type { AcademicYearDto, LevelDto } from '../../api/generated/schema'
import { Card, CardContent, Input, ActionIcon } from '../../components/ui'

interface ClassroomsFiltersProps {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  yearFilter: string
  setYearFilter: Dispatch<SetStateAction<string>>
  years: AcademicYearDto[]
  levelFilter: string
  setLevelFilter: Dispatch<SetStateAction<string>>
  levels: LevelDto[]
}

export function ClassroomsFilters({
  search,
  setSearch,
  setPage,
  yearFilter,
  setYearFilter,
  years,
  levelFilter,
  setLevelFilter,
  levels,
}: ClassroomsFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <Input
              aria-label="Rechercher une classe"
              placeholder="Rechercher une classe"
              leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <select
            aria-label="Année scolaire"
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value)
              setPage(1)
            }}
            className="sm:w-48 py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg"
          >
            <option value="">Toutes les années</option>
            {years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Niveau"
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(e.target.value)
              setPage(1)
            }}
            className="sm:w-44 py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg"
          >
            <option value="">Tous les niveaux</option>
            {levels.map((level) => (
              <option key={level.id} value={level.id}>
                {level.name}
              </option>
            ))}
          </select>
        </div>
      </CardContent>
    </Card>
  )
}
