import type { RecoveryReportDto, UnpaidReportResponseDto } from '../../api/types/reports'
import { Input } from '../../components/ui'
import type { UnpaidFilters } from './useUnpaidFilters'

interface UnpaidFiltersProps {
  effectiveYearId: string
  filters: UnpaidFilters
  recovery: RecoveryReportDto | undefined
  unpaidData: UnpaidReportResponseDto | undefined
}

export function UnpaidFilters({
  effectiveYearId,
  filters,
  recovery,
  unpaidData,
}: UnpaidFiltersProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
      <div>
        <label
          htmlFor="reports-filter-year"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Année scolaire
        </label>
        <select
          id="reports-filter-year"
          value={effectiveYearId}
          onChange={(e) => {
            filters.setYearId(e.target.value)
            filters.setClassroomId('')
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          {(recovery?.available_years ?? []).map((y) => (
            <option key={y.id} value={y.id}>
              {y.label} {y.is_archived ? '(archivée)' : y.is_active ? '(active)' : ''}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="reports-filter-classroom"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Classe
        </label>
        <select
          id="reports-filter-classroom"
          value={filters.classroomId}
          onChange={(e) => {
            filters.setClassroomId(e.target.value)
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">Toutes les classes</option>
          {(recovery?.classrooms ?? []).map((c) => (
            <option key={c.classroom} value={c.classroom}>
              {c.classroom_name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="reports-filter-installment"
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          Tranche non soldée
        </label>
        <select
          id="reports-filter-installment"
          value={filters.installmentLabel}
          onChange={(e) => {
            filters.setInstallmentLabel(e.target.value)
            filters.setPage(1)
          }}
          className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
        >
          <option value="">Toutes les tranches</option>
          {(unpaidData?.available_installment_labels ?? []).map((lbl) => (
            <option key={lbl} value={lbl}>
              {lbl}
            </option>
          ))}
        </select>
      </div>

      <Input
        label="Rechercher un élève"
        placeholder="Nom, matricule..."
        value={filters.search}
        onChange={(e) => {
          filters.setSearch(e.target.value)
          filters.setPage(1)
        }}
      />

      <label className="flex items-center gap-2 text-sm text-[var(--color-text)] pb-2 cursor-pointer">
        <input
          type="checkbox"
          checked={filters.overdueOnly}
          onChange={(e) => {
            filters.setOverdueOnly(e.target.checked)
            filters.setPage(1)
          }}
        />
        <span>En retard uniquement</span>
      </label>
    </div>
  )
}
