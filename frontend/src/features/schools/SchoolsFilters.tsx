import type { Dispatch, SetStateAction } from 'react'
import type { SchoolPlan } from '../../api/types/schoolsUsers'
import { Card, CardContent, Input, Badge } from '../../components/ui'

interface SchoolsFiltersProps {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  planFilter: '' | SchoolPlan
  setPlanFilter: Dispatch<SetStateAction<'' | SchoolPlan>>
  statusFilter: 'all' | 'true' | 'false'
  setStatusFilter: Dispatch<SetStateAction<'all' | 'true' | 'false'>>
  totalCount: number
}

export function SchoolsFilters({
  search,
  setSearch,
  setPage,
  planFilter,
  setPlanFilter,
  statusFilter,
  setStatusFilter,
  totalCount,
}: SchoolsFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-52">
            <Input
              aria-label="Rechercher une école"
              placeholder="Rechercher par nom ou ville..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <select
            aria-label="Filtrer par offre"
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value as '' | SchoolPlan)
              setPage(1)
            }}
            className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Toutes les offres</option>
            <option value="STARTER">Starter</option>
            <option value="STANDARD">Standard</option>
            <option value="PREMIUM">Premium</option>
          </select>

          <select
            aria-label="Filtrer par statut"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'true' | 'false')
              setPage(1)
            }}
            className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="all">Tous les statuts</option>
            <option value="true">Actives</option>
            <option value="false">Désactivées</option>
          </select>

          <Badge variant="neutral">
            {totalCount} résultat{totalCount > 1 ? 's' : ''}
          </Badge>
        </div>
      </CardContent>
    </Card>
  )
}
