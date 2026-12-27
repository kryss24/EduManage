import type { UseMutationResult } from '@tanstack/react-query'
import type { GradeWorkflowDetailDto, GradeWorkflowTargetInput } from '../../api/types/grades'
import { Card, CardContent, Alert } from '../../components/ui'
import type { PublishWorkflow } from './usePublishWorkflow'
import type { ReturnWorkflow } from './useReturnWorkflow'
import { WorkflowDetailHeader } from './WorkflowDetailHeader'
import { WorkflowStudentsTable } from './WorkflowStudentsTable'
import { WorkflowSubjectsTable } from './WorkflowSubjectsTable'

interface WorkflowDetailCardProps {
  detail: GradeWorkflowDetailDto
  validateWorkflow: UseMutationResult<
    GradeWorkflowDetailDto,
    Error,
    GradeWorkflowTargetInput,
    unknown
  >
  handleValidate: () => Promise<void>
  returning: ReturnWorkflow
  publishing: PublishWorkflow
}

export function WorkflowDetailCard({
  detail,
  validateWorkflow,
  handleValidate,
  returning,
  publishing,
}: WorkflowDetailCardProps) {
  return (
    <Card>
      <WorkflowDetailHeader
        detail={detail}
        validateWorkflow={validateWorkflow}
        handleValidate={handleValidate}
        returning={returning}
        publishing={publishing}
      />

      <CardContent className="space-y-4">
        {detail.summary.workflow_status === 'PUBLISHED' && (
          <Alert variant="info">
            Ces résultats sont publiés : la publication est irréversible et les notes sont
            verrouillées en lecture seule.
          </Alert>
        )}

        {detail.summary.last_return_comment && detail.summary.workflow_status === 'OPEN' && (
          <Alert variant="warning" title="Dernier commentaire de renvoi">
            {detail.summary.last_return_comment}
          </Alert>
        )}

        {detail.summary.own_grades && detail.summary.workflow_status === 'SUBMITTED' && (
          <p className="text-sm text-[var(--color-text-muted)]">
            Vous pouvez valider vos propres notes. Le journal de l’école le mentionne.
          </p>
        )}

        {detail.summary.own_child && detail.summary.workflow_status !== 'PUBLISHED' && (
          <Alert variant="info" title="Un enseignant note son propre enfant">
            C’est permis. Relisez les notes de la matière signalée avant de valider.
          </Alert>
        )}

        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text)] mb-2">
            Classement, moyennes et appréciations (à valider)
          </h3>
          {detail.students.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Aucun élève inscrit dans cette classe.
            </p>
          ) : (
            <WorkflowStudentsTable detail={detail} />
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text)] mb-2">
            Avancement par matière
          </h3>
          <WorkflowSubjectsTable detail={detail} />
        </div>
      </CardContent>
    </Card>
  )
}
