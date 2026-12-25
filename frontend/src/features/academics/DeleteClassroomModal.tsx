import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { ClassroomDto } from '../../api/generated/schema'
import { Modal, Button, Alert } from '../../components/ui'

interface DeleteClassroomModalProps {
  deleteTarget: ClassroomDto | null
  setDeleteTarget: Dispatch<SetStateAction<ClassroomDto | null>>
  deleteClassroom: UseMutationResult<void, Error, string, unknown>
  handleConfirmDelete: () => Promise<void>
  deleteError: string | null
}

export function DeleteClassroomModal({
  deleteTarget,
  setDeleteTarget,
  deleteClassroom,
  handleConfirmDelete,
  deleteError,
}: DeleteClassroomModalProps) {
  return (
    <Modal
      isOpen={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title="Supprimer la classe"
      footer={
        <>
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Annuler
          </Button>
          <Button
            variant="danger"
            isLoading={deleteClassroom.isPending}
            onClick={() => void handleConfirmDelete()}
          >
            Confirmer la suppression
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {deleteError && <Alert variant="danger">{deleteError}</Alert>}
        <p className="text-sm text-[var(--color-text)]">
          Voulez-vous vraiment supprimer la classe <strong>{deleteTarget?.name}</strong> (
          {deleteTarget?.academic_year_label}) ? Cette action est irréversible.
        </p>
      </div>
    </Modal>
  )
}
