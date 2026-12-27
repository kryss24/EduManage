import type { UseMutationResult } from '@tanstack/react-query'
import type { GradeWorkflowDetailDto, GradeWorkflowPublishInput } from '../../api/types/grades'
import { Modal, Alert, Button } from '../../components/ui'
import { extractMissingGradeItems } from '../../api/errors'
import { MissingGrades } from './MissingGrades'
import type { PublishWorkflow } from './usePublishWorkflow'

interface PublishWorkflowModalProps {
  publishing: PublishWorkflow
  detail: GradeWorkflowDetailDto | undefined
  publishWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowPublishInput,
    unknown
  >
}

export function PublishWorkflowModal({
  publishing,
  detail,
  publishWorkflow,
}: PublishWorkflowModalProps) {
  return (
    <Modal
      isOpen={publishing.publishOpen}
      onClose={() => publishing.setPublishOpen(false)}
      title={
        detail
          ? `Publier les résultats — ${detail.summary.classroom_name} (Séq. ${detail.summary.sequence_number})`
          : 'Publier les résultats'
      }
    >
      <form onSubmit={publishing.handlePublishSubmit} className="space-y-4">
        <Alert variant="warning" title="Action irréversible">
          Une fois publiés, les notes, moyennes et classements de cette séquence ne peuvent plus
          être modifiés ni renvoyés (sauf procédure exceptionnelle validée par la direction).
        </Alert>
        {publishing.publishError && (
          <Alert variant="danger">
            {publishing.publishError}
            <MissingGrades items={extractMissingGradeItems(publishWorkflow.error)} />
          </Alert>
        )}

        <label className="flex items-start gap-2 text-sm text-[var(--color-text)] cursor-pointer">
          <input
            type="checkbox"
            checked={publishing.publishConfirmed}
            onChange={(e) => publishing.setPublishConfirmed(e.target.checked)}
            className="mt-1"
          />
          <span>Je confirme que cette publication est définitive et irréversible.</span>
        </label>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => publishing.setPublishOpen(false)}
          >
            Annuler
          </Button>
          <Button
            type="submit"
            isLoading={publishWorkflow.isPending}
            disabled={!publishing.publishConfirmed}
          >
            Publier définitivement
          </Button>
        </div>
      </form>
    </Modal>
  )
}
