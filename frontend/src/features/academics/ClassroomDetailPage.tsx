import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ChartCard,
  Modal,
} from '../../components/ui'
import {
  formatGradeNumber,
} from '../../utils/gradeCalculations'
import {
  useBatchReportCardsExport,
  useStudentReportCardDownload,
} from '../documents/useDocumentDownloads'
import { useClassroomGradesSummaryQuery, useSubjectStatusesQuery } from '../grades/hooks'
import { SubjectCardsGrid } from '../grades/SubjectCardsGrid'
import { WorkflowStatusBadge } from '../grades/WorkflowStatusBadge'
import { useStudentsQuery } from '../students/hooks'
import { useSubjectsQuery } from '../subjects/hooks'
import {
  useClassroomTeacherMutations,
  useClassroomTeachersQuery,
  useTeachersQuery,
} from '../teachers/hooks'
import { useAcademicContext } from './academicContextStore'
import { useClassroomQuery } from './hooks'
import { usePassThreshold } from '../settings/schoolSettingsHooks'

export function ClassroomDetailPage() {
  const passThreshold = usePassThreshold()
  const { id } = useParams<{ id: string }>()
  const { user, permissions } = useAuth()
  const canAdminClass = hasFeatureAccess(permissions, 'classrooms', 'A')
  const canReadStudents = hasFeatureAccess(permissions, 'students', 'L')
  const canReadGrades = hasFeatureAccess(permissions, 'grades', 'L')
  const canDownloadReportCards = hasFeatureAccess(permissions, 'report_cards', 'L')
  const batchExport = useBatchReportCardsExport()
  const studentPdfDownload = useStudentReportCardDownload()
  const { sequences, currentSequence } = useAcademicContext()
  const [selectedSequenceId, setSelectedSequenceId] = useState('')

  const effectiveSequenceId = selectedSequenceId || currentSequence?.id || sequences[0]?.id || ''

  const classroomQuery = useClassroomQuery(id)
  const teachersSlotQuery = useClassroomTeachersQuery(id)
  const subjectsQuery = useSubjectsQuery(id ? { classroom: id, page_size: 100 } : {})
  const studentsQuery = useStudentsQuery(
    id && canReadStudents ? { classroom: id, page_size: 10 } : {},
  )
  const allTeachersQuery = useTeachersQuery(
    canAdminClass ? { is_active: true, page_size: 100 } : {},
  )
  const subjectStatusesQuery = useSubjectStatusesQuery(
    id ? { classroom: id, sequence: effectiveSequenceId || undefined } : {},
    Boolean(id && canReadGrades && effectiveSequenceId),
  )
  const classroomGradesQuery = useClassroomGradesSummaryQuery(
    id,
    effectiveSequenceId || undefined,
    Boolean(id && canReadGrades),
  )
  const { assignTeacher, unassignTeacher } = useClassroomTeacherMutations(id ?? '')

  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [assignError, setAssignError] = useState<string | null>(null)

  const backPath = user?.role === 'TEACHER' ? '/my-classes' : '/classrooms'

  if (classroomQuery.isLoading) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]" role="status">
        Chargement de la classe...
      </p>
    )
  }

  if (classroomQuery.isError || !classroomQuery.data) {
    return (
      <div className="space-y-4">
        <Link to={backPath} className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux classes
        </Link>
        <Alert variant="danger">
          {classroomQuery.error ? getHumanErrorMessage(classroomQuery.error) : 'Classe introuvable.'}
        </Alert>
      </div>
    )
  }

  const classroom = classroomQuery.data
  const slotData = teachersSlotQuery.data
  const subjects = subjectsQuery.data?.results ?? []
  const enrolledStudents = studentsQuery.data?.results ?? []
  const availableTeachers = allTeachersQuery.data?.results ?? []

  const handleAssignSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedTeacherId) return
    setAssignError(null)
    try {
      await assignTeacher.mutateAsync(selectedTeacherId)
      setFeedback('Enseignant affecté à la classe.')
      setSelectedTeacherId('')
      setAssignModalOpen(false)
    } catch (err) {
      setAssignError(getHumanErrorMessage(err))
    }
  }

  const handleUnassign = async (assignmentId: string) => {
    setAssignError(null)
    try {
      await unassignTeacher.mutateAsync(assignmentId)
      setFeedback('Affectation retirée.')
    } catch (err) {
      setAssignError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to={backPath} className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux classes
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-text)]">{classroom.name}</h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              Niveau {classroom.level_name} · Année {classroom.academic_year_label}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="info">{classroom.level_name}</Badge>
            <Badge variant="success">{classroom.students_count} élèves</Badge>
          </div>
        </div>
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}
      {assignError && !assignModalOpen && (
        <Alert variant="danger" onClose={() => setAssignError(null)}>
          {assignError}
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Élèves</CardTitle>
            {canReadStudents && (
              <Link
                to={`/students?classroom=${classroom.id}`}
                className="text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                Voir la liste complète
              </Link>
            )}
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!canReadStudents ? (
              <p className="text-[var(--color-text-muted)]">
                Effectif inscrit : <strong>{classroom.students_count}</strong> élève
                {classroom.students_count > 1 ? 's' : ''}.
              </p>
            ) : studentsQuery.isLoading ? (
              <p className="text-[var(--color-text-muted)]">Chargement des élèves...</p>
            ) : enrolledStudents.length === 0 ? (
              <p className="text-[var(--color-text-muted)]">
                Aucun élève inscrit dans cette classe pour le moment.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {enrolledStudents.slice(0, 6).map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between gap-2">
                    <Link
                      to={`/students/${s.id}`}
                      className="min-w-0 truncate font-medium text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                    >
                      {s.last_name} {s.first_name}
                    </Link>
                    <span className="shrink-0 text-xs font-mono text-[var(--color-text-muted)]">
                      {s.matricule}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CardTitle>Enseignants</CardTitle>
              {slotData && (
                <Badge variant={slotData.is_complete ? 'success' : 'warning'}>
                  {slotData.is_complete ? 'Complet (FR + EN)' : 'Incomplet'}
                </Badge>
              )}
            </div>
            {canAdminClass && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAssignError(null)
                  setAssignModalOpen(true)
                }}
              >
                Affecter un enseignant
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {teachersSlotQuery.isLoading ? (
              <p className="text-[var(--color-text-muted)]">Chargement des affectations...</p>
            ) : (
              <>
                {[
                  { label: 'Section Français (FR)', item: slotData?.fr_teacher ?? null },
                  { label: 'Section Anglais (EN)', item: slotData?.en_teacher ?? null },
                ].map(({ label, item }) => (
                  <div
                    key={label}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]"
                  >
                    <div>
                      <p className="text-xs font-medium text-[var(--color-text-muted)]">{label}</p>
                      {item ? (
                        <Link
                          to={`/teachers/${item.teacher_id}`}
                          className="font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                        >
                          {item.first_name} {item.last_name}
                        </Link>
                      ) : (
                        <p className="text-xs text-[var(--color-warning)] mt-0.5">
                          Aucun titulaire affecté
                        </p>
                      )}
                    </div>
                    {item && canAdminClass && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={unassignTeacher.isPending}
                        onClick={() => void handleUnassign(item.assignment_id)}
                      >
                        Retirer
                      </Button>
                    )}
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Matières</CardTitle>
            {canAdminClass && (
              <Link
                to="/subjects"
                className="text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                Gérer les matières
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {subjectsQuery.isLoading ? (
              <p className="text-sm text-[var(--color-text-muted)]">Chargement des matières...</p>
            ) : subjects.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                Aucune matière configurée pour cette classe.
              </p>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Matière</th>
                      <th scope="col" className="py-2 pr-3">Enseignant</th>
                      <th scope="col" className="py-2 text-right">Coef.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {subjects.map((subject) => (
                      <tr key={subject.id}>
                        <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                          {subject.name}
                        </th>
                        <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                          {subject.teacher_name} ({subject.teacher_section})
                        </td>
                        <td className="py-2 text-right">
                          <Badge variant="info">{subject.coefficient}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card id="classement">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Classement</CardTitle>
                {classroomGradesQuery.data?.workflow_status && (
                  <WorkflowStatusBadge status={classroomGradesQuery.data.workflow_status} />
                )}
              </div>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                Rangs, moyennes et appréciations affichés lorsque fournis par l’API
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canDownloadReportCards && effectiveSequenceId && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isLoading={batchExport.isStarting}
                  onClick={() => void batchExport.start(classroom.id, effectiveSequenceId)}
                >
                  Exporter les bulletins (PDF)
                </Button>
              )}
              {sequences.length > 0 && (
                <select
                  aria-label="Séquence de la classe"
                  value={effectiveSequenceId}
                  onChange={(e) => {
                    setSelectedSequenceId(e.target.value)
                    batchExport.reset()
                  }}
                  className="border border-[var(--color-border)] rounded-lg px-2.5 py-1 text-xs bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  {sequences.map((seq) => (
                    <option key={seq.id} value={seq.id}>
                      Séquence {seq.number}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {studentPdfDownload.error && (
              <Alert variant="warning" onClose={studentPdfDownload.clearError}>
                {studentPdfDownload.error}
              </Alert>
            )}

            {(batchExport.job || batchExport.error) && (
              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--color-text)]">
                    Export groupé des bulletins{' '}
                    {batchExport.job ? `(${batchExport.job.progress} %)` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    {batchExport.error && batchExport.job && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={batchExport.retryPoll}
                      >
                        Reprendre
                      </Button>
                    )}
                    {batchExport.job?.status === 'COMPLETED' && (
                      <Button
                        type="button"
                        size="sm"
                        isLoading={batchExport.isDownloadingFile}
                        onClick={() => void batchExport.downloadArchive()}
                      >
                        Télécharger l’archive
                      </Button>
                    )}
                  </div>
                </div>
                {batchExport.job && (
                  <div
                    role="progressbar"
                    aria-label="Progression de l’export des bulletins"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={batchExport.job.progress}
                    className="w-full h-2 rounded-full bg-[var(--color-surface)] overflow-hidden border border-[var(--color-border)]"
                  >
                    <div
                      className="h-full bg-[var(--color-primary)] transition-all"
                      style={{ width: `${batchExport.job.progress}%` }}
                    />
                  </div>
                )}
                {batchExport.error && <Alert variant="danger">{batchExport.error}</Alert>}
              </div>
            )}
            {classroomGradesQuery.isLoading ? (
              <p className="text-sm text-[var(--color-text-muted)]" role="status">
                Chargement de la synthèse de classe...
              </p>
            ) : classroomGradesQuery.isError ? (
              <Alert variant="danger">{getHumanErrorMessage(classroomGradesQuery.error)}</Alert>
            ) : !classroomGradesQuery.data || classroomGradesQuery.data.students.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                Aucune donnée de notes disponible pour cette classe.
              </p>
            ) : (
              (() => {
                const summary = classroomGradesQuery.data
                const showAverage = summary.students.some(
                  (s) => s.average !== undefined && s.average !== null,
                )
                const showRank = summary.students.some(
                  (s) => s.rank !== undefined && s.rank !== null,
                )
                const showAppreciation = summary.students.some(
                  (s) => s.appreciation !== undefined && s.appreciation !== null && s.appreciation !== '',
                )
                const sortedStudents = showRank
                  ? summary.students
                      .slice()
                      .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
                  : summary.students
                const rankedWithAvg = summary.students.filter(
                  (s) => s.average !== undefined && s.average !== null,
                )
                const passCount = rankedWithAvg.filter(
                  (s) => (s.average ?? 0) >= passThreshold,
                ).length
                const passRate =
                  rankedWithAvg.length > 0
                    ? Math.round((passCount / rankedWithAvg.length) * 1000) / 10
                    : null
                return (
                  <div className="space-y-3">
                    {passRate !== null && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-xs">
                        <span className="text-[var(--color-text-muted)]">
                          Taux de réussite (seuil {passThreshold}/20)
                        </span>
                        <span className="font-bold text-[var(--color-primary)]">
                          {passRate.toLocaleString('fr-FR')} % ({passCount}/{rankedWithAvg.length})
                        </span>
                      </div>
                    )}
                    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                        <tr>
                          <th scope="col" className="py-2 pr-3">
                            Élève
                          </th>
                          {showRank && (
                            <th scope="col" className="py-2 pr-3 text-center">
                              Rang
                            </th>
                          )}
                          {showAverage && (
                            <th scope="col" className="py-2 pr-3 text-right">
                              Moyenne
                            </th>
                          )}
                          {showAppreciation && (
                            <th scope="col" className="py-2 pr-3">
                              Appréciation
                            </th>
                          )}
                          <th scope="col" className="py-2 pr-3 text-right">
                            Matières notées
                          </th>
                          {canDownloadReportCards && effectiveSequenceId && (
                            <th scope="col" className="py-2 text-right">
                              Bulletin
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {sortedStudents.map((st) => (
                          <tr key={st.student_id}>
                            <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                              <Link
                                to={`/students/${st.student_id}`}
                                className="hover:text-[var(--color-primary)] hover:underline"
                              >
                                {st.last_name} {st.first_name}
                              </Link>
                            </th>
                            {showRank && (
                              <td className="py-2 pr-3 text-center">
                                {st.rank !== null && st.rank !== undefined ? `#${st.rank}` : '—'}
                              </td>
                            )}
                            {showAverage && (
                              <td className="py-2 pr-3 text-right font-semibold text-[var(--color-text)]">
                                {st.average !== null && st.average !== undefined
                                  ? `${formatGradeNumber(st.average)} / 20`
                                  : '—'}
                              </td>
                            )}
                            {showAppreciation && (
                              <td className="py-2 pr-3">
                                {st.appreciation ? (
                                  <Badge variant={(st.average ?? 0) >= passThreshold ? 'success' : 'warning'}>
                                    {st.appreciation}
                                  </Badge>
                                ) : (
                                  '—'
                                )}
                              </td>
                            )}
                            <td className="py-2 pr-3 text-right text-xs text-[var(--color-text-muted)]">
                              {st.graded_subjects_count} / {st.total_subjects_count}
                            </td>
                            {canDownloadReportCards && effectiveSequenceId && (
                              <td className="py-2 text-right">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={studentPdfDownload.isDownloading}
                                  onClick={() =>
                                    void studentPdfDownload.download(
                                      st.student_id,
                                      effectiveSequenceId,
                                    )
                                  }
                                >
                                  Bulletin PDF
                                </Button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  </div>
                )
              })()
            )}
          </CardContent>
        </Card>
      </div>

      {canReadGrades && (
        <div className="space-y-4">
          {classroomGradesQuery.data && classroomGradesQuery.data.evolution.length > 0 && (
            <ChartCard
              title="Moyenne générale de la classe par séquence"
              subtitle={`Évolution sur ${classroom.academic_year_label}`}
              badgeLabel={
                classroomGradesQuery.data.average_is_provisional
                  ? 'Provisoire · à valider'
                  : undefined
              }
              type="line"
              labels={classroomGradesQuery.data.evolution.map((pt) => pt.label)}
              datasets={[
                {
                  label: `Moyenne ${classroom.name} (/20)`,
                  data: classroomGradesQuery.data.evolution.map((pt) => pt.average),
                  color: '#0284c7',
                },
              ]}
              yMin={0}
              yMax={20}
              valueSuffix=" / 20"
              ariaLabel={`Évolution de la moyenne de ${classroom.name}`}
            />
          )}

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Saisie des notes par matière</CardTitle>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  État d’avancement des saisies pour la séquence sélectionnée
                </p>
              </div>
              {effectiveSequenceId && (
                <Link
                  to="/grades"
                  className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                >
                  Toutes les notes →
                </Link>
              )}
            </CardHeader>
            <CardContent>
              {subjectStatusesQuery.isLoading ? (
                <p className="text-sm text-[var(--color-text-muted)]" role="status">
                  Chargement des cartes matières...
                </p>
              ) : (
                <SubjectCardsGrid
                  items={subjectStatusesQuery.data?.results ?? []}
                  sequenceId={effectiveSequenceId}
                  headingLevel="h3"
                  emptyDescription="Aucune matière assignable à votre profil dans cette classe."
                />
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal
        isOpen={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={`Affecter un enseignant à ${classroom.name}`}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          {assignError && <Alert variant="danger">{assignError}</Alert>}

          <div>
            <label
              htmlFor="assign-classroom-teacher"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Enseignant
            </label>
            <select
              id="assign-classroom-teacher"
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              required
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Choisir un enseignant...</option>
              {availableTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.first_name} {t.last_name} ({t.language_section})
                </option>
              ))}
            </select>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Une classe accueille au plus un titulaire Français (FR) et un titulaire Anglais (EN).
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAssignModalOpen(false)}
            >
              Annuler
            </Button>
            <Button type="submit" isLoading={assignTeacher.isPending}>
              Affecter
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
