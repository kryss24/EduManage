import type { UseMutationResult } from '@tanstack/react-query'
import type { GradeWorkflowDetailDto, GradeWorkflowReturnInput } from '../../api/types/grades'
import { Modal, Alert, Button } from '../../components/ui'
import type { ReturnWorkflow } from './useReturnWorkflow'

interface ReturnWorkflowModalProps {
  returning: ReturnWorkflow
  detail: GradeWorkflowDetailDto | undefined
  returnWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowReturnInput,
    unknown
  >
}

export function ReturnWorkflowModal({
  returning,
  detail,
  returnWorkflow,
}: ReturnWorkflowModalProps) {
  return (
    <Modal
      isOpen={returning.returnOpen}
      onClose={() => returning.setReturnOpen(false)}
      title={
        detail
          ? `Renvoyer les notes — ${detail.summary.classroom_name} (Séq. ${detail.summary.sequence_number})`
          : 'Renvoyer les notes'
      }
    >
      <form onSubmit={returning.handleReturnSubmit} className="space-y-4">
        {returning.returnError && <Alert variant="danger">{returning.returnError}</Alert>}
        <div>
          <label
            htmlFor="return-workflow-comment"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Commentaire pour l’enseignant (obligatoire)
          </label>
          <textarea
            id="return-workflow-comment"
            rows={3}
            value={returning.returnComment}
            onChange={(e) => returning.setReturnComment(e.target.value)}
            placeholder="Précisez les corrections attendues..."
            required
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => returning.setReturnOpen(false)}>
            Annuler
          </Button>
          <Button
            type="submit"
            variant="danger"
            isLoading={returnWorkflow.isPending}
            disabled={returning.returnComment.trim().length < 3}
          >
            Confirmer le renvoi
          </Button>
        </div>
      </form>
    </Modal>
  )
}
