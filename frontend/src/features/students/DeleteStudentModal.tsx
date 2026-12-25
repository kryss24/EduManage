import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { StudentListItemDto } from '../../api/types/students'
import { Modal, Button, Alert } from '../../components/ui'

interface DeleteStudentModalProps {
  deleteTarget: StudentListItemDto | null
  setDeleteTarget: Dispatch<SetStateAction<StudentListItemDto | null>>
  deleteStudent: UseMutationResult<void, Error, string, unknown>
  handleConfirmDelete: () => Promise<void>
  deleteError: string | null
}

export function DeleteStudentModal({
  deleteTarget,
  setDeleteTarget,
  deleteStudent,
  handleConfirmDelete,
  deleteError,
}: DeleteStudentModalProps) {
  return (
    <Modal
      isOpen={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title="Supprimer l'élève"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
            Annuler
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={deleteStudent.isPending}
            onClick={handleConfirmDelete}
          >
            Confirmer la suppression
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {deleteError && <Alert variant="danger">{deleteError}</Alert>}
        <p className="text-[var(--color-text-muted)]">
          Voulez-vous supprimer le dossier de{' '}
          <strong>
            {deleteTarget?.first_name} {deleteTarget?.last_name}
          </strong>{' '}
          ({deleteTarget?.matricule}) ? Cette action est impossible si des notes ou paiements y sont
          déjà associés.
        </p>
      </div>
    </Modal>
  )
}
