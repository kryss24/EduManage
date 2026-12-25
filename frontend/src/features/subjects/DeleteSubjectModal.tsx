import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { SubjectDto } from '../../api/types/teachersSubjects'
import { Modal, Button, Alert } from '../../components/ui'

interface DeleteSubjectModalProps {
  deleteTarget: SubjectDto | null
  setDeleteTarget: Dispatch<SetStateAction<SubjectDto | null>>
  deleteSubject: UseMutationResult<void, Error, string, unknown>
  handleConfirmDelete: () => Promise<void>
  deleteError: string | null
}

export function DeleteSubjectModal({
  deleteTarget,
  setDeleteTarget,
  deleteSubject,
  handleConfirmDelete,
  deleteError,
}: DeleteSubjectModalProps) {
  return (
    <Modal
      isOpen={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title="Supprimer la matière"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
            Annuler
          </Button>
          <Button
            type="button"
            variant="danger"
            isLoading={deleteSubject.isPending}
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
          Voulez-vous supprimer la matière <strong>{deleteTarget?.name}</strong> (
          {deleteTarget?.classroom_name}) ? Cette action est refusée si des notes y sont déjà
          associées.
        </p>
      </div>
    </Modal>
  )
}
