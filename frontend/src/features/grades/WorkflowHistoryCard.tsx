import type { GradeWorkflowDetailDto } from '../../api/types/grades'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui'
import { formatDateTimeFr } from '../../utils/formatters'
import { HISTORY_ACTION_LABELS } from './workflowLabels'

interface WorkflowHistoryCardProps {
  detail: GradeWorkflowDetailDto
}

export function WorkflowHistoryCard({ detail }: WorkflowHistoryCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Historique des changements d’état</CardTitle>
      </CardHeader>
      <CardContent>
        {detail.history.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            Aucun changement d’état enregistré pour cette séquence.
          </p>
        ) : (
          <ul className="space-y-3">
            {detail.history.map((evt) => (
              <li
                key={evt.id}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--color-text)]">
                    {HISTORY_ACTION_LABELS[evt.action]}
                  </span>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {formatDateTimeFr(evt.created_at)} · {evt.actor_name}
                  </span>
                </div>
                {evt.own_grades && (
                  <p className="mt-1 text-xs text-[#853300]">
                    {evt.actor_name} a validé aussi ses propres notes.
                  </p>
                )}
                {evt.comment && (
                  <p className="text-xs text-[var(--color-text-muted)] mt-1">
                    Commentaire : {evt.comment}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
