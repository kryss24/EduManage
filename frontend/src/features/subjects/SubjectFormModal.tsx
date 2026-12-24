import type { ClassroomDto } from '../../api/generated/schema'
import { Modal, Alert, Input, Button } from '../../components/ui'
import type { SubjectForm } from './useSubjectForm'

interface SubjectFormModalProps {
  form: SubjectForm
  classrooms: ClassroomDto[]
  saving: boolean
}

export function SubjectFormModal({ form, classrooms, saving }: SubjectFormModalProps) {
  return (
    <Modal
      isOpen={form.formOpen}
      onClose={() => form.setFormOpen(false)}
      title={form.editingSubject ? `Modifier ${form.editingSubject.name}` : 'Ajouter une matière'}
    >
      <form onSubmit={form.handleFormSubmit} className="space-y-4">
        {form.formError && <Alert variant="danger">{form.formError}</Alert>}

        <div>
          <label
            htmlFor="subject-classroom-select"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Classe
          </label>
          <select
            id="subject-classroom-select"
            value={form.formClassroomId}
            disabled={Boolean(form.editingSubject)}
            onChange={(e) => {
              form.setFormClassroomId(e.target.value)
              form.setFormTeacherId('')
            }}
            required
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)] disabled:bg-[var(--color-surface-muted)]"
          >
            <option value="">Sélectionner une classe...</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {form.fieldErrors.classroom && (
            <p className="text-xs text-[var(--color-danger)] mt-1">{form.fieldErrors.classroom}</p>
          )}
        </div>

        <Input
          label="Nom de la matière"
          placeholder="Ex. Mathématiques"
          value={form.formName}
          onChange={(e) => form.setFormName(e.target.value)}
          error={form.fieldErrors.name}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="subject-teacher-select"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Enseignant (affecté à la classe)
            </label>
            <select
              id="subject-teacher-select"
              value={form.formTeacherId}
              onChange={(e) => form.setFormTeacherId(e.target.value)}
              required
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Sélectionner un enseignant...</option>
              {form.assignedFormTeachers.map((t) => (
                <option key={t.teacher_id} value={t.teacher_id}>
                  {t.first_name} {t.last_name} ({t.section})
                </option>
              ))}
            </select>
            {form.fieldErrors.teacher && (
              <p className="text-xs text-[var(--color-danger)] mt-1">{form.fieldErrors.teacher}</p>
            )}
            {form.formClassroomId &&
              !form.formTeachersQuery.isLoading &&
              form.assignedFormTeachers.length === 0 && (
                <p className="text-xs text-[var(--color-warning)] mt-1">
                  Affectez d’abord un enseignant FR ou EN dans le détail de cette classe.
                </p>
              )}
          </div>

          <Input
            label="Coefficient"
            type="number"
            min={1}
            max={20}
            step={1}
            value={form.formCoeff}
            onChange={(e) => form.setFormCoeff(e.target.value)}
            error={form.fieldErrors.coefficient}
            required
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => form.setFormOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
