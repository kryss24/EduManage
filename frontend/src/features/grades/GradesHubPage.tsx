import { useState } from 'react'
import { extractMissingGradeItems, getHumanErrorMessage } from '../../api/errors'
import type { GradeWorkflowMissingSubjectDto } from '../../api/types/grades'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  PaginationBar,
} from '../../components/ui'
import {
  PROVISIONAL_PASS_THRESHOLD,
  formatGradeNumber,
} from '../../utils/gradeCalculations'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { GradeWorkflowAdminPanel } from './GradeWorkflowAdminPanel'
import {
  useGradeRecordsQuery,
  useGradeWorkflowMutations,
  useGradeWorkflowsQuery,
  useSubjectStatusesQuery,
} from './hooks'
import { SubjectCardsGrid } from './SubjectCardsGrid'
import { WorkflowStatusBadge } from './WorkflowStatusBadge'

export function GradesHubPage() {
  const { user, permissions } = useAuth()
  const { activeYear, sequences, currentSequence } = useAcademicContext()
  const isTeacher = user?.role === 'TEACHER'
  const canAdminGrades = hasFeatureAccess(permissions, 'grades', 'A')
  const canSubmitGrades = hasFeatureAccess(permissions, 'grades', 'E')

  const [activeTab, setActiveTab] = useState<'entry' | 'records' | 'validation'>('entry')
  const [classroomId, setClassroomId] = useState('')
  const [sequenceId, setSequenceId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [missingItems, setMissingItems] = useState<GradeWorkflowMissingSubjectDto[]>([])

  const effectiveSequenceId = sequenceId || currentSequence?.id || sequences[0]?.id || ''

  const classroomsQuery = useClassroomsQuery({ page_size: 100, ordering: 'level__order' })
  const statusesQuery = useSubjectStatusesQuery(
    {
      classroom: classroomId || undefined,
      sequence: effectiveSequenceId || undefined,
    },
    Boolean(effectiveSequenceId),
  )

  const workflowsQuery = useGradeWorkflowsQuery(
    {
      classroom: classroomId || undefined,
      sequence: effectiveSequenceId || undefined,
    },
    Boolean(effectiveSequenceId) && activeTab === 'entry',
  )
  const { submitWorkflow } = useGradeWorkflowMutations()

  const handleSubmitClassGrades = async (targetClassroomId: string, targetClassName: string) => {
    if (!effectiveSequenceId) return
    setSubmitFeedback(null)
    setSubmitError(null)
    setMissingItems([])
    try {
      await submitWorkflow.mutateAsync({
        classroom: targetClassroomId,
        sequence: effectiveSequenceId,
      })
      setSubmitFeedback(
        `Les notes de ${targetClassName} ont été soumises pour validation par l’administration.`,
      )
    } catch (err) {
      setSubmitError(getHumanErrorMessage(err))
      setMissingItems(extractMissingGradeItems(err))
    }
  }

  const recordsQuery = useGradeRecordsQuery(
    {
      page,
      page_size: 20,
      classroom: classroomId || undefined,
      subject: subjectId || undefined,
      sequence: effectiveSequenceId || undefined,
      search: search.trim() || undefined,
    },
    activeTab === 'records',
  )

  const classrooms = classroomsQuery.data?.results ?? []
  const subjectStatuses = statusesQuery.data?.results ?? []
  const workflowItems = workflowsQuery.data?.results ?? []
  const records = recordsQuery.data?.results ?? []
  const recordsSummary = recordsQuery.data?.summary
  const totalRecords = recordsQuery.data?.count ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des notes</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isTeacher
              ? 'Saisissez les notes de vos matières, soumettez vos classes et consultez les classements.'
              : 'Suivez l’avancement de saisie, validez et publiez les notes par classe et séquence.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'entry' ? 'primary' : 'secondary'}
            onClick={() => setActiveTab('entry')}
          >
            Saisie par matière
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'records' ? 'primary' : 'secondary'}
            onClick={() => setActiveTab('records')}
          >
            Notes enregistrées
          </Button>
          {canAdminGrades && (
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'validation' ? 'primary' : 'secondary'}
              onClick={() => setActiveTab('validation')}
            >
              Validation & Publication
            </Button>
          )}
        </div>
      </div>

      {/* Barre de filtres commune */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="grades-filter-classroom"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Classe
            </label>
            <select
              id="grades-filter-classroom"
              value={classroomId}
              onChange={(e) => {
                setClassroomId(e.target.value)
                setSubjectId('')
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">{isTeacher ? 'Toutes mes classes' : 'Toutes les classes'}</option>
              {classrooms.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="grades-filter-sequence"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Séquence {activeYear ? `(${activeYear.label})` : ''}
            </label>
            <select
              id="grades-filter-sequence"
              value={effectiveSequenceId}
              onChange={(e) => {
                setSequenceId(e.target.value)
                setPage(1)
              }}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              {sequences.map((seq) => (
                <option key={seq.id} value={seq.id}>
                  Séquence {seq.number} (Trim. {seq.trimester})
                  {currentSequence?.id === seq.id ? ' — en cours' : ''}
                </option>
              ))}
            </select>
          </div>

          {activeTab === 'records' && (
            <>
              <div>
                <label
                  htmlFor="grades-filter-subject"
                  className="block text-sm font-medium text-[var(--color-text)] mb-1"
                >
                  Matière
                </label>
                <select
                  id="grades-filter-subject"
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value)
                    setPage(1)
                  }}
                  className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  <option value="">Toutes les matières</option>
                  {subjectStatuses.map((s) => (
                    <option key={s.subject} value={s.subject}>
                      {s.subject_name} ({s.classroom_name})
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="Rechercher élève / matière"
                placeholder="Nom, matricule..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
              />
            </>
          )}
        </CardContent>
      </Card>

      {activeTab === 'validation' && canAdminGrades ? (
        <GradeWorkflowAdminPanel classroomId={classroomId} sequenceId={effectiveSequenceId} />
      ) : activeTab === 'entry' ? (
        <div className="space-y-4">
          {submitFeedback && (
            <Alert variant="success" onClose={() => setSubmitFeedback(null)}>
              {submitFeedback}
            </Alert>
          )}
          {submitError && (
            <Alert variant="danger" onClose={() => { setSubmitError(null); setMissingItems([]) }}>
              <p>{submitError}</p>
              {missingItems.length > 0 && (
                <ul className="mt-2 list-disc list-inside space-y-1 text-xs">
                  {missingItems.map((m) => (
                    <li key={m.subject}>
                      <strong>{m.subject_name}</strong> ({m.teacher_name}) : {m.missing_count} note(s)
                      manquante(s) sur {m.total_students} —{' '}
                      {m.missing_students
                        .slice(0, 4)
                        .map((s) => `${s.full_name} (${s.matricule})`)
                        .join(', ')}
                      {m.missing_students.length > 4
                        ? ` et ${m.missing_students.length - 4} autre(s)`
                        : ''}
                    </li>
                  ))}
                </ul>
              )}
            </Alert>
          )}

          {workflowItems.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Statut de validation par classe (Séquence sélectionnée)</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {workflowItems.map((wf) => (
                  <div
                    key={`${wf.classroom}:${wf.sequence}`}
                    className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[var(--color-text)]">
                        {wf.classroom_name}
                      </span>
                      <WorkflowStatusBadge status={wf.workflow_status} />
                    </div>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {wf.completed_subjects}/{wf.total_subjects} matières complètes ·{' '}
                      {wf.entered_grades}/{wf.total_expected_grades} notes
                    </p>
                    {wf.last_return_comment && wf.workflow_status === 'OPEN' && (
                      <p className="text-xs text-[var(--color-warning)]">
                        Commentaire de renvoi : {wf.last_return_comment}
                      </p>
                    )}
                    {canSubmitGrades &&
                      wf.workflow_status === 'OPEN' &&
                      !wf.is_year_archived && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          isLoading={submitWorkflow.isPending}
                          onClick={() =>
                            void handleSubmitClassGrades(wf.classroom, wf.classroom_name)
                          }
                        >
                          Soumettre pour validation
                        </Button>
                      )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {statusesQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(statusesQuery.error)}</Alert>
          ) : statusesQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement des matières...
            </p>
          ) : (
            <SubjectCardsGrid items={subjectStatuses} sequenceId={effectiveSequenceId} />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {recordsSummary && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Moyenne pondérée (provisoire · à valider)
                  </p>
                  <p className="text-xl font-bold text-[var(--color-text)] mt-1">
                    {recordsSummary.average !== null
                      ? `${formatGradeNumber(recordsSummary.average)} / 20`
                      : '—'}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Notes ≥ {PROVISIONAL_PASS_THRESHOLD}/20 (seuil provisoire à valider)
                  </p>
                  <p className="text-xl font-bold text-emerald-700 mt-1">
                    {recordsSummary.pass_count} réussie{recordsSummary.pass_count > 1 ? 's' : ''}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Notes &lt; {PROVISIONAL_PASS_THRESHOLD}/20 (à valider)
                  </p>
                  <p className="text-xl font-bold text-amber-700 mt-1">
                    {recordsSummary.fail_count} en difficulté
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Notes enregistrées ({totalRecords})</CardTitle>
              <Badge variant="warning">
                Seuil provisoire {PROVISIONAL_PASS_THRESHOLD}/20 (à valider)
              </Badge>
            </CardHeader>
            <CardContent>
              {recordsQuery.isError ? (
                <Alert variant="danger">{getHumanErrorMessage(recordsQuery.error)}</Alert>
              ) : recordsQuery.isLoading ? (
                <p className="text-sm text-[var(--color-text-muted)]" role="status">
                  Chargement des notes...
                </p>
              ) : records.length === 0 ? (
                <EmptyState
                  title="Aucune note enregistrée"
                  description="Aucune note ne correspond aux filtres sélectionnés."
                />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                        <tr>
                          <th scope="col" className="py-2 pr-3">
                            Élève
                          </th>
                          <th scope="col" className="py-2 pr-3">
                            Classe
                          </th>
                          <th scope="col" className="py-2 pr-3">
                            Matière
                          </th>
                          <th scope="col" className="py-2 pr-3">
                            Séquence
                          </th>
                          <th scope="col" className="py-2 pr-3 text-right">
                            Note
                          </th>
                          <th scope="col" className="py-2 text-right">
                            Mention (à valider)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {records.map((rec) => (
                          <tr key={rec.id}>
                            <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                              {rec.student_name}{' '}
                              <span className="text-xs font-normal text-[var(--color-text-muted)]">
                                ({rec.student_matricule})
                              </span>
                            </th>
                            <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                              {rec.classroom_name}
                            </td>
                            <td className="py-2 pr-3 text-[var(--color-text)]">
                              {rec.subject_name}{' '}
                              <span className="text-xs text-[var(--color-text-muted)]">
                                (coef. {rec.coefficient})
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                              Séq. {rec.sequence_number}
                            </td>
                            <td className="py-2 pr-3 text-right font-semibold text-[var(--color-text)]">
                              {formatGradeNumber(rec.value)} / 20
                            </td>
                            <td className="py-2 text-right">
                              <Badge variant={rec.pass_status === 'PASS' ? 'success' : 'danger'}>
                                {rec.pass_status === 'PASS' ? 'Réussi' : 'Échoué'}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <PaginationBar
                    page={page}
                    totalCount={totalRecords}
                    pageSize={20}
                    hasNext={Boolean(recordsQuery.data?.next)}
                    hasPrevious={Boolean(recordsQuery.data?.previous)}
                    onPageChange={setPage}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
