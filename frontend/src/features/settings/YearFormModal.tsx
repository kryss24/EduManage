import type { UseMutationResult } from '@tanstack/react-query'
import type { AcademicYearDto, AcademicYearInput } from '../../api/generated/schema'
import { Modal, Alert, Input, Button } from '../../components/ui'
import type { YearForm } from './useYearForm'

interface YearFormModalProps {
  yearForm: YearForm
  createYear: UseMutationResult<AcademicYearDto, Error, AcademicYearInput, unknown>
  updateYear: UseMutationResult<
    AcademicYearDto,
    Error,
    { id: string; payload: Partial<AcademicYearInput> },
    unknown
  >
}

export function YearFormModal({ yearForm, createYear, updateYear }: YearFormModalProps) {
  return (
    <Modal
      isOpen={yearForm.yearModalOpen}
      onClose={() => yearForm.setYearModalOpen(false)}
      title={
        yearForm.editingYear
          ? `Modifier l'année ${yearForm.editingYear.label}`
          : 'Nouvelle année scolaire'
      }
    >
      <form id="year-form" onSubmit={yearForm.handleYearSubmit} className="space-y-4">
        {yearForm.yearError && <Alert variant="danger">{yearForm.yearError}</Alert>}
        <Input
          label="Libellé"
          placeholder="Ex. 2026-2027"
          value={yearForm.label}
          onChange={(e) => yearForm.setLabel(e.target.value)}
          error={yearForm.yearFieldErrors.label}
          required
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Date de début"
            type="date"
            value={yearForm.startDate}
            onChange={(e) => yearForm.setStartDate(e.target.value)}
            error={yearForm.yearFieldErrors.start_date}
            required
          />
          <Input
            label="Date de fin"
            type="date"
            value={yearForm.endDate}
            onChange={(e) => yearForm.setEndDate(e.target.value)}
            error={yearForm.yearFieldErrors.end_date}
            required
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
          <Button variant="secondary" onClick={() => yearForm.setYearModalOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={createYear.isPending || updateYear.isPending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
