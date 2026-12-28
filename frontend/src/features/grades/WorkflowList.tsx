import type { UseQueryResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  GradeWorkflowStatus,
  GradeWorkflowItemDto,
  GradeWorkflowListResponseDto,
} from '../../api/types/grades'
import { Card, CardHeader, CardTitle, CardContent, Alert, EmptyState } from '../../components/ui'
import { OwnChild, OwnGrades } from './OwnGrades'
import { WorkflowStatusBadge } from './WorkflowStatusBadge'

interface WorkflowListProps {
  items: GradeWorkflowItemDto[]
  statusFilter: '' | GradeWorkflowStatus
  setStatusFilter: Dispatch<SetStateAction<'' | GradeWorkflowStatus>>
  workflowsQuery: UseQueryResult<GradeWorkflowListResponseDto, Error>
  effectiveClassroomId: string
  setSelectedClassroomId: Dispatch<SetStateAction<string>>
  setFeedback: Dispatch<SetStateAction<string | null>>
  setActionError: Dispatch<SetStateAction<string | null>>
}

export function WorkflowList({
  items,
  statusFilter,
  setStatusFilter,
  workflowsQuery,
  effectiveClassroomId,
  setSelectedClassroomId,
  setFeedback,
  setActionError,
}: WorkflowListProps) {
  return (
    <Card className="lg:col-span-5">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Classes à valider ({items.length})</CardTitle>
        <div>
          <label htmlFor="workflow-status-filter" className="sr-only">
            Filtrer par statut de validation
          </label>
          <select
            id="workflow-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as '' | GradeWorkflowStatus)}
            className="border border-[var(--color-border)] rounded-lg px-2.5 py-1 text-xs bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Tous les statuts</option>
            <option value="OPEN">Ouvertes</option>
            <option value="SUBMITTED">Soumises</option>
            <option value="VALIDATED">Validées</option>
            <option value="PUBLISHED">Publiées</option>
          </select>
        </div>
      </CardHeader>
      <CardContent>
        {workflowsQuery.isError ? (
          <Alert variant="danger">{getHumanErrorMessage(workflowsQuery.error)}</Alert>
        ) : workflowsQuery.isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)]" role="status">
            Chargement des classes...
          </p>
        ) : items.length === 0 ? (
          <EmptyState
            title="Aucune classe trouvée"
            description="Aucune classe ne correspond aux filtres sélectionnés."
          />
        ) : (
          <ul className="divide-y divide-[var(--color-border)]">
            {items.map((item) => {
              const isSelected = item.classroom === effectiveClassroomId
              return (
                <li
                  key={`${item.classroom}:${item.sequence}`}
                  className="py-2 first:pt-0 last:pb-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClassroomId(item.classroom)
                      setFeedback(null)
                      setActionError(null)
                    }}
                    className={`w-full text-left rounded-lg px-3 py-2.5 border transition-colors ${
                      isSelected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)]/40'
                        : 'border-transparent hover:bg-[var(--color-surface-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[var(--color-text)]">
                        {item.classroom_name} — Séq. {item.sequence_number}{' '}
                        {item.own_grades && <OwnGrades />}{' '}
                        {item.own_child && <OwnChild several />}
                      </span>
                      <WorkflowStatusBadge status={item.workflow_status} />
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] mt-1">
                      {item.completed_subjects}/{item.total_subjects} matières complètes ·{' '}
                      {item.entered_grades}/{item.total_expected_grades} notes
                    </p>
                    {item.last_return_comment && item.workflow_status === 'OPEN' && (
                      <p className="text-xs text-[var(--color-warning)] mt-1">
                        Renvoyée : {item.last_return_comment}
                      </p>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
