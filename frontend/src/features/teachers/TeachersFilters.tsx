import type { Dispatch, SetStateAction } from 'react'
import type { ClassroomDto } from '../../api/generated/schema'
import type { LanguageSection } from '../../api/types/teachersSubjects'
import { Card, CardContent, Input, ActionIcon } from '../../components/ui'

interface TeachersFiltersProps {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  classroomFilter: string
  setClassroomFilter: Dispatch<SetStateAction<string>>
  classrooms: ClassroomDto[]
  sectionFilter: '' | LanguageSection
  setSectionFilter: Dispatch<SetStateAction<'' | LanguageSection>>
  totalCount: number
}

export function TeachersFilters({
  search,
  setSearch,
  setPage,
  classroomFilter,
  setClassroomFilter,
  classrooms,
  sectionFilter,
  setSectionFilter,
  totalCount,
}: TeachersFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <Input
              aria-label="Rechercher un enseignant"
              leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
              placeholder="Nom, prénom, e-mail ou téléphone..."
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
            aria-label="Filtrer par section linguistique"
            value={sectionFilter}
            onChange={(e) => {
              setSectionFilter(e.target.value as '' | LanguageSection)
              setPage(1)
            }}
            className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Toutes les sections</option>
            <option value="FR">Français (FR)</option>
            <option value="EN">Anglais (EN)</option>
          </select>

          <p className="text-sm text-[var(--color-text-muted)]">
            {totalCount} résultat{totalCount > 1 ? 's' : ''}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
