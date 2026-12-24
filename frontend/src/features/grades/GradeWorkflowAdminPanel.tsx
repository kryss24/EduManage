import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { GradeWorkflowHistoryAction, GradeWorkflowStatus } from '../../api/types/grades'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
} from '../../components/ui'
import { formatDateTimeFr } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { GradeStatusBadge } from './GradeStatusBadge'
import {
  useGradeWorkflowDetailQuery,
  useGradeWorkflowMutations,
  useGradeWorkflowsQuery,
} from './hooks'
import { WorkflowStatusBadge } from './WorkflowStatusBadge'

const HISTORY_ACTION_LABELS: Record<GradeWorkflowHistoryAction, string> = {
  SUBMITTED: 'Soumission pour validation',
  VALIDATED: 'Validation des notes',
  RETURNED: 'Renvoi pour correction',
  PUBLISHED: 'Publication définitive',
}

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

  const [returnOpen, setReturnOpen] = useState(false)
  const [returnComment, setReturnComment] = useState('')
  const [returnError, setReturnError] = useState<string | null>(null)

  const [publishOpen, setPublishOpen] = useState(false)
  const [publishConfirmed, setPublishConfirmed] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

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
      : items[0]?.classroom ?? '')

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

  const handleReturnSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!detail) return
    setReturnError(null)
    if (returnComment.trim().length < 3) {
      setReturnError('Saisissez un commentaire explicatif (au moins 3 caractères).')
      return
    }
    try {
      await returnWorkflow.mutateAsync({
        classroom: detail.summary.classroom,
        sequence: detail.summary.sequence,
        comment: returnComment.trim(),
      })
      setReturnComment('')
      setReturnOpen(false)
      setFeedback(
        `Les notes de ${detail.summary.classroom_name} ont été renvoyées à l'enseignant avec votre commentaire.`,
      )
    } catch (err) {
      setReturnError(getHumanErrorMessage(err))
    }
  }

  const handlePublishSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!detail) return
    setPublishError(null)
    if (!publishConfirmed) {
      setPublishError('Cochez la confirmation d’irréversibilité pour continuer.')
      return
    }
    try {
      await publishWorkflow.mutateAsync({
        classroom: detail.summary.classroom,
        sequence: detail.summary.sequence,
        confirm_irreversible: true,
      })
      setPublishConfirmed(false)
      setPublishOpen(false)
      setFeedback(
        `Les résultats de ${detail.summary.classroom_name} (Séquence ${detail.summary.sequence_number}) sont publiés définitivement.`,
      )
    } catch (err) {
      setPublishError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-4">
      {feedback && <Alert variant="success">{feedback}</Alert>}
      {actionError && <Alert variant="danger">{actionError}</Alert>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
                    <li key={`${item.classroom}:${item.sequence}`} className="py-2 first:pt-0 last:pb-0">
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
                            {item.classroom_name} — Séq. {item.sequence_number}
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
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>
                        Revue — {detail.summary.classroom_name} (Séquence{' '}
                        {detail.summary.sequence_number})
                      </CardTitle>
                      <WorkflowStatusBadge status={detail.summary.workflow_status} />
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)] mt-1">
                      Année {detail.summary.academic_year_label} · Trimestre{' '}
                      {detail.summary.trimester} · Vue de revue en lecture seule
                    </p>
                  </div>

                  {!detail.summary.is_year_archived && (
                    <div className="flex flex-wrap items-center gap-2">
                      {detail.summary.workflow_status === 'SUBMITTED' && (
                        <Button
                          type="button"
                          size="sm"
                          isLoading={validateWorkflow.isPending}
                          onClick={() => void handleValidate()}
                        >
                          Valider
                        </Button>
                      )}
                      {(detail.summary.workflow_status === 'SUBMITTED' ||
                        detail.summary.workflow_status === 'VALIDATED') && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setReturnError(null)
                            setReturnOpen(true)
                          }}
                        >
                          Renvoyer avec commentaire
                        </Button>
                      )}
                      {detail.summary.workflow_status === 'VALIDATED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            setPublishError(null)
                            setPublishConfirmed(false)
                            setPublishOpen(true)
                          }}
                        >
                          Publier les résultats
                        </Button>
                      )}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  {detail.summary.workflow_status === 'PUBLISHED' && (
                    <Alert variant="info">
                      Ces résultats sont publiés : la publication est irréversible et les notes
                      sont verrouillées en lecture seule.
                    </Alert>
                  )}

                  {detail.summary.last_return_comment &&
                    detail.summary.workflow_status === 'OPEN' && (
                      <Alert variant="warning" title="Dernier commentaire de renvoi">
                        {detail.summary.last_return_comment}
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
                      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                        <table className="w-full text-sm text-left">
                          <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                            <tr>
                              <th scope="col" className="py-2 pr-3">Rang</th>
                              <th scope="col" className="py-2 pr-3">Élève</th>
                              <th scope="col" className="py-2 pr-3 text-right">Matières</th>
                              <th scope="col" className="py-2 pr-3 text-right">Moyenne</th>
                              <th scope="col" className="py-2">Appréciation</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-ruling)]">
                            {detail.students.map((st) => (
                              <tr key={st.student_id}>
                                <td className="py-2 pr-3 font-semibold text-[var(--color-text)]">
                                  {st.rank !== null && st.rank !== undefined ? `#${st.rank}` : '—'}
                                </td>
                                <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                                  {st.last_name} {st.first_name}{' '}
                                  <span className="text-xs font-normal text-[var(--color-text-muted)]">
                                    ({st.matricule})
                                  </span>
                                </th>
                                <td className="py-2 pr-3 text-right text-xs text-[var(--color-text-muted)]">
                                  {st.graded_subjects_count} / {st.total_subjects_count}
                                </td>
                                <td className="py-2 pr-3 text-right font-semibold">
                                  {st.average !== null && st.average !== undefined
                                    ? `${formatGradeNumber(st.average)} / 20`
                                    : '—'}
                                </td>
                                <td className="py-2">
                                  {st.appreciation ? (
                                    <Badge
                                      variant={
                                        (st.average ?? 0) >= 10 ? 'success' : 'warning'
                                      }
                                    >
                                      {st.appreciation}
                                    </Badge>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-text)] mb-2">
                      Avancement par matière
                    </h3>
                    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                      <table className="w-full text-sm text-left">
                        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                          <tr>
                            <th scope="col" className="py-2 pr-3">Matière</th>
                            <th scope="col" className="py-2 pr-3">Enseignant</th>
                            <th scope="col" className="py-2 pr-3">État</th>
                            <th scope="col" className="py-2 text-right">Moyenne</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-ruling)]">
                          {detail.subjects.map((subj) => (
                            <tr key={subj.subject}>
                              <th scope="row" className="py-2 pr-3 font-medium">
                                {subj.subject_name} (coef. {subj.coefficient})
                              </th>
                              <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                                {subj.teacher_name}
                              </td>
                              <td className="py-2 pr-3">
                                <GradeStatusBadge status={subj.entry_status} />{' '}
                                <span className="text-xs text-[var(--color-text-muted)] ml-1">
                                  {subj.graded_count}/{subj.total_students}
                                </span>
                              </td>
                              <td className="py-2 text-right font-medium">
                                {subj.class_average !== null
                                  ? `${formatGradeNumber(subj.class_average)} / 20`
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </CardContent>
              </Card>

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
            </>
          )}
        </div>
      </div>

      {/* Modale renvoi avec commentaire */}
      <Modal
        isOpen={returnOpen}
        onClose={() => setReturnOpen(false)}
        title={
          detail
            ? `Renvoyer les notes — ${detail.summary.classroom_name} (Séq. ${detail.summary.sequence_number})`
            : 'Renvoyer les notes'
        }
      >
        <form onSubmit={handleReturnSubmit} className="space-y-4">
          {returnError && <Alert variant="danger">{returnError}</Alert>}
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
              value={returnComment}
              onChange={(e) => setReturnComment(e.target.value)}
              placeholder="Précisez les corrections attendues..."
              required
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setReturnOpen(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              variant="danger"
              isLoading={returnWorkflow.isPending}
              disabled={returnComment.trim().length < 3}
            >
              Confirmer le renvoi
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modale publication irréversible */}
      <Modal
        isOpen={publishOpen}
        onClose={() => setPublishOpen(false)}
        title={
          detail
            ? `Publier les résultats — ${detail.summary.classroom_name} (Séq. ${detail.summary.sequence_number})`
            : 'Publier les résultats'
        }
      >
        <form onSubmit={handlePublishSubmit} className="space-y-4">
          <Alert variant="warning" title="Action irréversible">
            Une fois publiés, les notes, moyennes et classements de cette séquence ne peuvent plus
            être modifiés ni renvoyés (sauf procédure exceptionnelle validée par la direction).
          </Alert>
          {publishError && <Alert variant="danger">{publishError}</Alert>}

          <label className="flex items-start gap-2 text-sm text-[var(--color-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={publishConfirmed}
              onChange={(e) => setPublishConfirmed(e.target.checked)}
              className="mt-1"
            />
            <span>Je confirme que cette publication est définitive et irréversible.</span>
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPublishOpen(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              isLoading={publishWorkflow.isPending}
              disabled={!publishConfirmed}
            >
              Publier définitivement
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
