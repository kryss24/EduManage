import type {
  PaymentRecordStatus,
  PaymentEntryType,
  PaymentSummaryDto,
} from '../../api/types/payments'
import { Input, ActionIcon } from '../../components/ui'
import type { LedgerFilters } from './useLedgerFilters'

interface LedgerFiltersProps {
  filters: LedgerFilters
  effectiveYearId: string
  summary: PaymentSummaryDto | undefined
}

export function LedgerFilters({ filters, effectiveYearId, summary }: LedgerFiltersProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end bg-[var(--color-bg)] p-4">
      <div className="lg:col-span-3">
        <Input
          leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
          label="Rechercher élève / reçu"
          placeholder="Nom, matricule, EDU-..."
          value={filters.search}
          onChange={(e) => {
            filters.setSearch(e.target.value)
            filters.setPage(1)
          }}
        />
      </div>

      <div className="lg:col-span-3">
        <label
          htmlFor="finance-center-year"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Année scolaire
        </label>
        <select
          id="finance-center-year"
          value={effectiveYearId}
          onChange={(e) => {
            filters.setYearId(e.target.value)
            filters.setClassroomId('')
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          {(summary?.available_years ?? []).map((y) => (
            <option key={y.id} value={y.id}>
              {y.label} {y.is_archived ? '(archivée)' : y.is_active ? '(active)' : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="lg:col-span-3">
        <label
          htmlFor="finance-center-classroom"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Classe
        </label>
        <select
          id="finance-center-classroom"
          value={filters.classroomId}
          onChange={(e) => {
            filters.setClassroomId(e.target.value)
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">Toutes les classes</option>
          {(summary?.classrooms ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="lg:col-span-3">
        <label
          htmlFor="finance-center-status"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Statut
        </label>
        <select
          id="finance-center-status"
          value={filters.statusFilter}
          onChange={(e) => {
            filters.setStatusFilter(e.target.value as '' | PaymentRecordStatus)
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">Tous</option>
          <option value="VALID">Valides</option>
          <option value="CANCELLED">Annulés</option>
        </select>
      </div>

      <div className="lg:col-span-4">
        <label
          htmlFor="finance-center-type"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Flux
        </label>
        <select
          id="finance-center-type"
          value={filters.entryTypeFilter}
          onChange={(e) => {
            filters.setEntryTypeFilter(e.target.value as '' | PaymentEntryType)
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">Entrées & Sorties</option>
          <option value="INCOME">Entrées (Pensions)</option>
          <option value="EXPENSE">Sorties (Salaires)</option>
        </select>
      </div>

      <div className="lg:col-span-4">
        <Input
          label="Du"
          type="date"
          value={filters.dateFrom}
          onChange={(e) => {
            filters.setDateFrom(e.target.value)
            filters.setPage(1)
          }}
        />
      </div>

      <div className="lg:col-span-4">
        <Input
          label="Au"
          type="date"
          value={filters.dateTo}
          onChange={(e) => {
            filters.setDateTo(e.target.value)
            filters.setPage(1)
          }}
        />
      </div>
    </div>
  )
}
