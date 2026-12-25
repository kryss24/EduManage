import type { Dispatch, SetStateAction } from 'react'
import type { ClassroomDto } from '../../api/generated/schema'
import { Card, CardContent, Input, ActionIcon } from '../../components/ui'

interface SubjectsFiltersProps {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  classroomFilter: string
  setClassroomFilter: Dispatch<SetStateAction<string>>
  classrooms: ClassroomDto[]
  subjectsLabel: string
}

export function SubjectsFilters({
  search,
  setSearch,
  classroomFilter,
  setClassroomFilter,
  classrooms,
  subjectsLabel,
}: SubjectsFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <Input
              aria-label="Rechercher une matière"
              leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
              placeholder="Nom de la matière..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
              }}
            />
          </div>

          <select
            aria-label="Filtrer par classe"
            value={classroomFilter}
            onChange={(e) => {
              setClassroomFilter(e.target.value)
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

          <p className="text-sm text-[var(--color-text-muted)]">{subjectsLabel}</p>
        </div>
      </CardContent>
    </Card>
  )
}
