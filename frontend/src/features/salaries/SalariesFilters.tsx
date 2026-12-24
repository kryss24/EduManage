import type { Dispatch, SetStateAction } from 'react'
import type { SalaryPaymentStatus } from '../../api/types/salaries'
import { Card, CardContent, Input } from '../../components/ui'

interface SalariesFiltersProps {
  month: string
  setMonth: Dispatch<SetStateAction<string>>
  setPage: Dispatch<SetStateAction<number>>
  setHistoryPage: Dispatch<SetStateAction<number>>
  statusFilter: '' | SalaryPaymentStatus
  setStatusFilter: Dispatch<SetStateAction<'' | SalaryPaymentStatus>>
  search: string
  setSearch: Dispatch<SetStateAction<string>>
}

export function SalariesFilters({
  month,
  setMonth,
  setPage,
  setHistoryPage,
  statusFilter,
  setStatusFilter,
  search,
  setSearch,
}: SalariesFiltersProps) {
  return (
    <Card>
      <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <Input
          label="Mois de paie"
          type="month"
          value={month}
          onChange={(e) => {
            setMonth(e.target.value)
            setPage(1)
            setHistoryPage(1)
          }}
        />

        <div>
          <label
            htmlFor="salaries-filter-status"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Statut
          </label>
          <select
            id="salaries-filter-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | SalaryPaymentStatus)
              setPage(1)
            }}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Tous les enseignants</option>
            <option value="UNPAID">Non payés</option>
            <option value="PAID">Payés</option>
          </select>
        </div>

        <Input
          label="Rechercher un enseignant"
          placeholder="Nom, prénom, e-mail..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
      </CardContent>
    </Card>
  )
}
