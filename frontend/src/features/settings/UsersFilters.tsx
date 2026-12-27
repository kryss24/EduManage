import type { Dispatch, SetStateAction } from 'react'
import type { ManageableUserRole } from '../../api/types/schoolsUsers'
import { SCHOOL_ROLE_LABELS } from '../spaces/posts'
import { Input } from '../../components/ui'

interface UsersFiltersProps {
  search: string
  setSearch: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  roleFilter: '' | ManageableUserRole
  setRoleFilter: Dispatch<SetStateAction<'' | ManageableUserRole>>
  statusFilter: 'all' | 'true' | 'false'
  setStatusFilter: Dispatch<SetStateAction<'all' | 'true' | 'false'>>
}

export function UsersFilters({
  search,
  setSearch,
  setPage,
  roleFilter,
  setRoleFilter,
  statusFilter,
  setStatusFilter,
}: UsersFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex-1 min-w-48">
        <Input
          aria-label="Rechercher un utilisateur"
          placeholder="Nom, prénom ou e-mail..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
      </div>

      <select
        aria-label="Filtrer par rôle"
        value={roleFilter}
        onChange={(e) => {
          setRoleFilter(e.target.value as '' | ManageableUserRole)
          setPage(1)
        }}
        className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
      >
        <option value="">Tous les rôles</option>
        <option value="SCHOOL_ADMIN">{SCHOOL_ROLE_LABELS.SCHOOL_ADMIN}</option>
        <option value="TEACHER">{SCHOOL_ROLE_LABELS.TEACHER}</option>
        <option value="CASHIER">{SCHOOL_ROLE_LABELS.CASHIER}</option>
        <option value="PARENT">{SCHOOL_ROLE_LABELS.PARENT}</option>
      </select>

      <select
        aria-label="Filtrer par état du compte"
        value={statusFilter}
        onChange={(e) => {
          setStatusFilter(e.target.value as 'all' | 'true' | 'false')
          setPage(1)
        }}
        className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
      >
        <option value="all">Tous les états</option>
        <option value="true">Actifs</option>
        <option value="false">Désactivés</option>
      </select>
    </div>
  )
}
