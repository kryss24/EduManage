import type { UseMutationResult } from '@tanstack/react-query'
import type { LevelDto, LevelInput } from '../../api/generated/schema'
import { Modal, Alert, Input, Button } from '../../components/ui'
import type { LevelForm } from './useLevelForm'

interface LevelFormModalProps {
  form: LevelForm
  createLevel: UseMutationResult<LevelDto, Error, LevelInput, unknown>
  updateLevel: UseMutationResult<
    LevelDto,
    Error,
    { id: string; payload: Partial<LevelInput> },
    unknown
  >
}

export function LevelFormModal({ form, createLevel, updateLevel }: LevelFormModalProps) {
  return (
    <Modal
      isOpen={form.modalOpen}
      onClose={() => form.setModalOpen(false)}
      title={form.editing ? `Modifier le niveau ${form.editing.name}` : 'Ajouter un niveau'}
    >
      <form id="level-form" onSubmit={form.handleSubmit} className="space-y-4">
        {form.formError && <Alert variant="danger">{form.formError}</Alert>}
        <Input
          label="Nom du niveau"
          placeholder="Ex. SIL"
          value={form.name}
          onChange={(e) => form.setName(e.target.value)}
          error={form.fieldErrors.name}
          required
        />
        <Input
          label="Ordre (optionnel)"
          type="number"
          min={1}
          placeholder="Automatique si laissé vide"
          value={form.order}
          onChange={(e) => form.setOrder(e.target.value)}
          error={form.fieldErrors.order}
        />
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
          <Button variant="secondary" onClick={() => form.setModalOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={createLevel.isPending || updateLevel.isPending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
