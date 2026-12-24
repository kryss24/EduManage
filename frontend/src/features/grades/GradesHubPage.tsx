import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { extractMissingGradeItems, getHumanErrorMessage } from '../../api/errors'
import type { GradeWorkflowMissingSubjectDto } from '../../api/types/grades'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  ActionIcon,
  Alert,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DividerTabs,
  EmptyState,
  Input,
  PaginationBar,
  ProgressLine,
  StatusText,
  SummaryStrip,
} from '../../components/ui'
import {
  PROVISIONAL_PASS_THRESHOLD,
  formatGradeNumber,
} from '../../utils/gradeCalculations'
import { useAcademicContext } from '../academics/academicContextStore'
import { ClassroomLabel } from '../academics/ClassroomLabel'
import { useClassroomsQuery } from '../academics/hooks'
import { useClassroomColor } from '../academics/useClassroomColor'
import { GradeWorkflowAdminPanel } from './GradeWorkflowAdminPanel'
import {
  useGradeRecordsQuery,
  useGradeWorkflowMutations,
  useGradeWorkflowsQuery,
  useSubjectStatusesQuery,
} from './hooks'
import { useOfflineGrids } from '../offline/useOfflineGrids'
import { SubjectCardsGrid } from './SubjectCardsGrid'
import { WorkflowStatusBadge } from './WorkflowStatusBadge'

export function GradesHubPage() {
  const { user, permissions } = useAuth()
  const [searchParams] = useSearchParams()
  const offlineGrids = useOfflineGrids()
  const { activeYear, sequences, currentSequence } = useAcademicContext()
  const getClassroomColor = useClassroomColor()
  const isTeacher = user?.role === 'TEACHER'
  const canAdminGrades = hasFeatureAccess(permissions, 'grades', 'A')
  const canSubmitGrades = hasFeatureAccess(permissions, 'grades', 'E')

  const [activeTab, setActiveTab] = useState<'entry' | 'records' | 'validation'>(
    canAdminGrades && searchParams.get('tab') === 'validation' ? 'validation' : 'entry',
  )
  const [classroomId, setClassroomId] = useState(searchParams.get('classroom') ?? '')
  const [sequenceId, setSequenceId] = useState(searchParams.get('sequence') ?? '')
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
  // Même ordre que la page Classes : du CP1 au CM2 plutôt qu'alphabétique.
  const classroomRank = new Map(classrooms.map((c, index) => [c.id, index]))
  const workflowItems = [...(workflowsQuery.data?.results ?? [])].sort(
    (a, b) =>
      (classroomRank.get(a.classroom) ?? classrooms.length) -
      (classroomRank.get(b.classroom) ?? classrooms.length),
  )
  const statusGroups = [...new Set(subjectStatuses.map((item) => item.classroom))]
    .sort(
      (a, b) =>
        (classroomRank.get(a) ?? classrooms.length) - (classroomRank.get(b) ?? classrooms.length),
    )
    .map((classroom) => {
      const items = subjectStatuses.filter((item) => item.classroom === classroom)
      return { classroom, name: items[0]!.classroom_name, items }
    })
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
      </div>

      {offlineGrids.length > 0 && (
        <Link to="/grades/offline" className="text-action text-sm text-[var(--color-action)]">
          Mes grilles hors connexion ({offlineGrids.length})
        </Link>
      )}

      <DividerTabs
        label="Sections des notes"
        tabs={[
          { id: 'entry', label: 'Saisie par matière' },
          { id: 'records', label: 'Notes enregistrées' },
          ...(canAdminGrades
            ? [{ id: 'validation' as const, label: 'Validation & Publication' }]
            : []),
        ]}
        active={activeTab}
        onChange={setActiveTab}
      >
      <div className="space-y-6">
      {/* Barre de filtres commune */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_1fr_1fr] gap-3 items-end border-b border-[var(--color-ruling)] pb-5">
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
      </div>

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
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[var(--color-brand-navy)]">
                Avancement par classe
              </h2>
              <div
                className="overflow-x-auto rounded-lg border border-[var(--color-ruling)]"
                tabIndex={0}
                role="region"
                aria-label="Avancement par classe"
              >
                <table className="w-full text-sm text-left">
                  <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                    <tr>
                      <th scope="col" className="w-12 px-2 py-2.5 text-right font-normal border-r-2 border-[var(--color-accent)]/55">
                        N°
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">Classe</th>
                      <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">
                        Matières complètes
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">
                        Notes saisies
                      </th>
                      <th scope="col" className="px-4 py-2.5 font-semibold">Statut</th>
                      <th scope="col" className="px-4 py-2.5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-ruling)]">
                    {workflowItems.map((wf, index) => {
                      const color = getClassroomColor(wf.classroom)
                      return (
                        <tr key={`${wf.classroom}:${wf.sequence}`} className="hover:bg-[var(--color-bg)]">
                          <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                            {index + 1}
                          </td>
                          <th scope="row" className="px-4 py-2.5">
                            <ClassroomLabel name={wf.classroom_name} color={color} />
                          </th>
                          <td className="px-4 py-2.5 tabular-nums">
                            {wf.completed_subjects} / {wf.total_subjects}
                          </td>
                          <td className="px-4 py-2.5 tabular-nums">
                            {wf.entered_grades} / {wf.total_expected_grades}
                            <ProgressLine
                              value={
                                wf.total_expected_grades > 0
                                  ? (wf.entered_grades / wf.total_expected_grades) * 100
                                  : 0
                              }
                              color={color}
                              className="mt-1 min-w-28 max-w-36"
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <WorkflowStatusBadge status={wf.workflow_status} />
                            {wf.last_return_comment && wf.workflow_status === 'OPEN' && (
                              <p className="mt-1 min-w-40 text-xs text-[var(--color-warning)]">
                                Commentaire de renvoi : {wf.last_return_comment}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {canSubmitGrades &&
                            wf.workflow_status === 'OPEN' &&
                            !wf.is_year_archived ? (
                              <button
                                type="button"
                                className="text-action text-[var(--color-primary)] disabled:opacity-50"
                                disabled={submitWorkflow.isPending}
                                onClick={() =>
                                  void handleSubmitClassGrades(wf.classroom, wf.classroom_name)
                                }
                              >
                                Soumettre pour validation
                              </button>
                            ) : (
                              <span className="text-[var(--color-text-muted)]">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <h2 className="pt-2 text-base font-bold text-[var(--color-brand-navy)]">
            Saisie par matière
          </h2>
          {statusesQuery.isError ? (
            <Alert variant="danger">{getHumanErrorMessage(statusesQuery.error)}</Alert>
          ) : statusesQuery.isLoading ? (
            <p className="text-sm text-[var(--color-text-muted)]" role="status">
              Chargement des matières...
            </p>
          ) : (
            statusGroups.length > 1 ? (
              <div className="divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
                {statusGroups.map((group, index) => (
                  <details key={group.classroom} open={index === 0} className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-3 px-1 py-3 text-sm focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]">
                      <ClassroomLabel
                        name={group.name}
                        color={getClassroomColor(group.classroom)}
                      />
                      <span className="text-[var(--color-text-muted)]">
                        {group.items.length} matière{group.items.length > 1 ? 's' : ''} ·{' '}
                        {group.items.filter((item) => item.entry_status === 'COMPLETE').length}{' '}
                        complète(s)
                      </span>
                      <ActionIcon
                        name="chevron"
                        className="ml-auto w-4 h-4 text-[var(--color-primary)] group-open:rotate-180"
                      />
                    </summary>
                    <div className="pb-5 pt-1">
                      <SubjectCardsGrid
                        items={group.items}
                        sequenceId={effectiveSequenceId}
                        headingLevel="h3"
                      />
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <SubjectCardsGrid
                items={subjectStatuses}
                sequenceId={effectiveSequenceId}
                headingLevel="h3"
              />
            )
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {recordsSummary && (
            <SummaryStrip
              framed
              items={[
                {
                  label: 'Moyenne pondérée (provisoire · à valider)',
                  value:
                    recordsSummary.average !== null
                      ? `${formatGradeNumber(recordsSummary.average)} / 20`
                      : '—',
                },
                {
                  label: `Notes ≥ ${PROVISIONAL_PASS_THRESHOLD}/20 (seuil provisoire à valider)`,
                  value: `${recordsSummary.pass_count} réussie${recordsSummary.pass_count > 1 ? 's' : ''}`,
                },
                {
                  label: `Notes < ${PROVISIONAL_PASS_THRESHOLD}/20 (à valider)`,
                  value: `${recordsSummary.fail_count} en difficulté`,
                },
              ]}
            />
          )}

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Notes enregistrées ({totalRecords})</CardTitle>
              <p className="text-xs text-[var(--color-text-muted)]">
                Seuil provisoire {PROVISIONAL_PASS_THRESHOLD}/20 (à valider)
              </p>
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
                  <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                    <table className="w-full text-sm text-left">
                      <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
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
                      <tbody className="divide-y divide-[var(--color-ruling)]">
                        {records.map((rec) => (
                          <tr key={rec.id}>
                            <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                              {rec.student_name}{' '}
                              <span className="text-xs font-normal text-[var(--color-text-muted)]">
                                ({rec.student_matricule})
                              </span>
                            </th>
                            <td className="py-2 pr-3">
                              <ClassroomLabel
                                name={rec.classroom_name}
                                color={getClassroomColor(rec.classroom)}
                              />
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
                              <StatusText tone={rec.pass_status === 'PASS' ? 'success' : 'danger'}>
                                {rec.pass_status === 'PASS' ? 'Réussi' : 'Échoué'}
                              </StatusText>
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
      </DividerTabs>
    </div>
  )
}
