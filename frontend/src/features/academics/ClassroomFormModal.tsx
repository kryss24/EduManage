import type { UseMutationResult } from '@tanstack/react-query'
import type {
  LevelDto,
  AcademicYearDto,
  ClassroomDto,
  ClassroomCreateInput,
  ClassroomUpdateInput,
} from '../../api/generated/schema'
import { Modal, Alert, Input, Button } from '../../components/ui'
import type { ClassroomForm } from './useClassroomForm'

interface ClassroomFormModalProps {
  form: ClassroomForm
  levels: LevelDto[]
  years: AcademicYearDto[]
  createClassroom: UseMutationResult<ClassroomDto, Error, ClassroomCreateInput, unknown>
  updateClassroom: UseMutationResult<
    ClassroomDto,
    Error,
    { id: string; payload: ClassroomUpdateInput },
    unknown
  >
}

export function ClassroomFormModal({
  form,
  levels,
  years,
  createClassroom,
  updateClassroom,
}: ClassroomFormModalProps) {
  return (
    <Modal
      isOpen={form.formOpen}
      onClose={() => form.setFormOpen(false)}
      title={form.editing ? `Modifier la classe ${form.editing.name}` : 'Ajouter une classe'}
    >
      <form id="classroom-form" onSubmit={form.handleFormSubmit} className="space-y-4">
        {form.formError && <Alert variant="danger">{form.formError}</Alert>}

        <Input
          label="Nom de la classe"
          placeholder="Ex. CM2 A"
          value={form.name}
          onChange={(e) => form.setName(e.target.value)}
          error={form.fieldErrors.name}
          required
        />

        <div>
          <label
            htmlFor="classroom-level"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Niveau
          </label>
          <select
            id="classroom-level"
            value={form.levelId}
            onChange={(e) => form.setLevelId(e.target.value)}
            required
            className="w-full py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg"
          >
            <option value="">Sélectionner un niveau</option>
            {levels.map((level) => (
              <option key={level.id} value={level.id}>
                {level.name}
              </option>
            ))}
          </select>
          {form.fieldErrors.level && (
            <p className="mt-1 text-xs text-[var(--color-danger)]">{form.fieldErrors.level}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="classroom-year"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Année scolaire
          </label>
          <select
            id="classroom-year"
            value={form.academicYearId}
            onChange={(e) => form.setAcademicYearId(e.target.value)}
            disabled={Boolean(form.editing)}
            required
            className="w-full py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg disabled:bg-gray-100 disabled:text-gray-500"
          >
            <option value="">Sélectionner une année</option>
            {years.map((year) => (
              <option key={year.id} value={year.id} disabled={year.is_archived && !form.editing}>
                {year.label}
                {year.is_active ? ' (Active)' : ''}
                {year.is_archived ? ' (Archivée)' : ''}
              </option>
            ))}
          </select>
          {form.editing && (
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              L’année scolaire ne peut pas être modifiée après la création.
            </p>
          )}
          {form.fieldErrors.academic_year && (
            <p className="mt-1 text-xs text-[var(--color-danger)]">
              {form.fieldErrors.academic_year}
            </p>
          )}
        </div>

        <Input
          label="Capacité (facultatif)"
          type="number"
          min={1}
          max={32767}
          step={1}
          placeholder="Ex. 40"
          helperText="Nombre de places prévu dans la classe."
          value={form.capacity}
          onChange={(e) => form.setCapacity(e.target.value)}
          error={form.fieldErrors.capacity}
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
          <Button variant="secondary" onClick={() => form.setFormOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={createClassroom.isPending || updateClassroom.isPending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
