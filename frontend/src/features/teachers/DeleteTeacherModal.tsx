import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { TeacherDto } from '../../api/types/teachersSubjects'
import { Modal, Button, Alert } from '../../components/ui'

interface DeleteTeacherModalProps {
  deleteTarget: TeacherDto | null
  setDeleteTarget: Dispatch<SetStateAction<TeacherDto | null>>
  deleteTeacher: UseMutationResult<void, Error, string, unknown>
  handleConfirmDelete: () => Promise<void>
  deleteError: string | null
}

export function DeleteTeacherModal({
  deleteTarget,
  setDeleteTarget,
  deleteTeacher,
  handleConfirmDelete,
  deleteError,
}: DeleteTeacherModalProps) {
  return (
    <Modal
      isOpen={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title="Supprimer l'enseignant"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
            Annuler
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={deleteTeacher.isPending}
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
          Voulez-vous supprimer{' '}
          <strong>
            {deleteTarget?.first_name} {deleteTarget?.last_name}
          </strong>{' '}
          ? Cette action est refusée si l’enseignant est encore affecté à des classes ou des
          matières.
        </p>
      </div>
    </Modal>
  )
}
