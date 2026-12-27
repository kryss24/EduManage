import { useState } from 'react'
import { extractMissingGradeItems, getHumanErrorMessage } from '../../api/errors'
import type { GradeWorkflowStatus } from '../../api/types/grades'
import { Alert, Card, CardContent, EmptyState } from '../../components/ui'
import {
  useGradeWorkflowDetailQuery,
  useGradeWorkflowMutations,
  useGradeWorkflowsQuery,
} from './hooks'
import { useReturnWorkflow } from './useReturnWorkflow'
import { usePublishWorkflow } from './usePublishWorkflow'
import { MissingGrades } from './MissingGrades'
import { WorkflowList } from './WorkflowList'
import { WorkflowDetailCard } from './WorkflowDetailCard'
import { WorkflowHistoryCard } from './WorkflowHistoryCard'
import { ReturnWorkflowModal } from './ReturnWorkflowModal'
import { PublishWorkflowModal } from './PublishWorkflowModal'

export function GradeWorkflowAdminPanel({
  classroomId,
  sequenceId,
}: {
  classroomId?: string
  sequenceId: string
}) {
  const [statusFilter, setStatusFilter] = useState<'' | GradeWorkflowStatus>('')
  const [selectedClassroomId, setSelectedClassroomId] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const workflowsQuery = useGradeWorkflowsQuery(
    {
      classroom: classroomId || undefined,
      sequence: sequenceId || undefined,
      status: statusFilter || undefined,
    },
    Boolean(sequenceId),
  )

  const items = workflowsQuery.data?.results ?? []
  const effectiveClassroomId =
    (classroomId && items.some((i) => i.classroom === classroomId) && classroomId) ||
    (selectedClassroomId && items.some((i) => i.classroom === selectedClassroomId)
      ? selectedClassroomId
      : (items[0]?.classroom ?? ''))

  const detailQuery = useGradeWorkflowDetailQuery(
    effectiveClassroomId || undefined,
    sequenceId || undefined,
    Boolean(effectiveClassroomId && sequenceId),
  )
  const detail = detailQuery.data

  const { validateWorkflow, returnWorkflow, publishWorkflow } = useGradeWorkflowMutations()

  const handleValidate = async () => {
    if (!detail) return
    setFeedback(null)
    setActionError(null)
    try {
      await validateWorkflow.mutateAsync({
        classroom: detail.summary.classroom,
        sequence: detail.summary.sequence,
      })
      setFeedback(
        `Les notes de ${detail.summary.classroom_name} (Séquence ${detail.summary.sequence_number}) ont été validées.`,
      )
    } catch (err) {
      setActionError(getHumanErrorMessage(err))
    }
  }
  const returning = useReturnWorkflow({ detail, returnWorkflow, setFeedback })
  const publishing = usePublishWorkflow({ detail, publishWorkflow, setFeedback })

  return (
    <div className="space-y-4">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {actionError && (
        <Alert variant="danger">
          {actionError}
          <MissingGrades items={extractMissingGradeItems(validateWorkflow.error)} />
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <WorkflowList
          items={items}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          workflowsQuery={workflowsQuery}
          effectiveClassroomId={effectiveClassroomId}
          setSelectedClassroomId={setSelectedClassroomId}
          setFeedback={setFeedback}
          setActionError={setActionError}
        />

        <div className="lg:col-span-7 space-y-4">
          {detailQuery.isLoading ? (
            <Card>
              <CardContent className="p-6">
                <p className="text-sm text-[var(--color-text-muted)]" role="status">
                  Chargement de la revue des notes...
                </p>
              </CardContent>
            </Card>
          ) : detailQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(detailQuery.error)}</Alert>
          ) : !detail ? (
            <EmptyState
              title="Sélectionnez une classe"
              description="Choisissez une classe et une séquence pour examiner les notes et gérer la validation."
            />
          ) : (
            <>
              <WorkflowDetailCard
                detail={detail}
                validateWorkflow={validateWorkflow}
                handleValidate={handleValidate}
                returning={returning}
                publishing={publishing}
              />

              <WorkflowHistoryCard detail={detail} />
            </>
          )}
        </div>
      </div>

      {/* Modale renvoi avec commentaire */}
      <ReturnWorkflowModal returning={returning} detail={detail} returnWorkflow={returnWorkflow} />

      {/* Modale publication irréversible */}
      <PublishWorkflowModal
        publishing={publishing}
        detail={detail}
        publishWorkflow={publishWorkflow}
      />
    </div>
  )
}
