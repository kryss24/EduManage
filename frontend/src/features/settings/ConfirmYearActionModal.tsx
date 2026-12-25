import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import type { AcademicYearDto, SequenceDto } from '../../api/generated/schema'
import { Modal, Button, Alert } from '../../components/ui'

interface ConfirmYearActionModalProps {
  confirmAction:
    | { type: 'delete-year'; year: AcademicYearDto }
    | { type: 'archive-year'; year: AcademicYearDto }
    | { type: 'delete-sequence'; seq: SequenceDto }
    | null
  setConfirmAction: Dispatch<
    SetStateAction<
      | { type: 'delete-year'; year: AcademicYearDto }
      | { type: 'archive-year'; year: AcademicYearDto }
      | { type: 'delete-sequence'; seq: SequenceDto }
      | null
    >
  >
  deleteYear: UseMutationResult<void, Error, string, unknown>
  archiveYear: UseMutationResult<AcademicYearDto, Error, string, unknown>
  deleteSequence: UseMutationResult<void, Error, string, unknown>
  handleConfirmAction: () => Promise<void>
  actionError: string | null
}

export function ConfirmYearActionModal({
  confirmAction,
  setConfirmAction,
  deleteYear,
  archiveYear,
  deleteSequence,
  handleConfirmAction,
  actionError,
}: ConfirmYearActionModalProps) {
  return (
    <Modal
      isOpen={Boolean(confirmAction)}
      onClose={() => setConfirmAction(null)}
      title={
        confirmAction?.type === 'archive-year'
          ? "Archiver l'année scolaire"
          : confirmAction?.type === 'delete-sequence'
            ? 'Supprimer la séquence'
            : "Supprimer l'année scolaire"
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => setConfirmAction(null)}>
            Annuler
          </Button>
          <Button
            variant="danger"
            isLoading={deleteYear.isPending || archiveYear.isPending || deleteSequence.isPending}
            onClick={() => void handleConfirmAction()}
          >
            Confirmer
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {actionError && <Alert variant="danger">{actionError}</Alert>}
        <p className="text-sm text-[var(--color-text)]">
          {confirmAction?.type === 'archive-year' &&
            `Archiver l'année ${confirmAction.year.label} la placera définitivement en lecture seule.`}
          {confirmAction?.type === 'delete-year' &&
            `Confirmez-vous la suppression de l'année ${confirmAction.year.label} ?`}
          {confirmAction?.type === 'delete-sequence' &&
            `Confirmez-vous la suppression de la séquence ${confirmAction.seq.number} ?`}
        </p>
      </div>
    </Modal>
  )
}
