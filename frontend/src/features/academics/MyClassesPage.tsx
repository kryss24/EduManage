import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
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
} from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useClassroomGradesSummaryQuery } from '../grades/hooks'
import { WorkflowStatusBadge } from '../grades/WorkflowStatusBadge'
import { useAcademicContext } from './academicContextStore'
import { useClassroomsQuery } from './hooks'
import { usePassThreshold } from '../settings/schoolSettingsHooks'

export function MyClassesPage() {
  const passThreshold = usePassThreshold()
  const { sequences, currentSequence } = useAcademicContext()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedClassroomId, setSelectedClassroomId] = useState('')
  const [selectedSequenceId, setSelectedSequenceId] = useState('')
  const [studentSearch, setStudentSearch] = useState('')

  const query = useClassroomsQuery({
    page,
    page_size: 12,
    search: search.trim() || undefined,
    ordering: 'level__order',
  })

  const classrooms = useMemo(() => query.data?.results ?? [], [query.data?.results])
  const totalCount = query.data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / 12))

  const activeClassroom =
    classrooms.find((c) => c.id === selectedClassroomId) ?? classrooms[0]
  const effectiveSequenceId = selectedSequenceId || currentSequence?.id || sequences[0]?.id || ''

  const summaryQuery = useClassroomGradesSummaryQuery(
    activeClassroom?.id,
    effectiveSequenceId || undefined,
    Boolean(activeClassroom?.id && effectiveSequenceId),
  )

  const summary = summaryQuery.data
  const showRank = Boolean(
    summary?.students.some((s) => s.rank !== undefined && s.rank !== null),
  )
  const showAverage = Boolean(
    summary?.students.some((s) => s.average !== undefined && s.average !== null),
  )
  const showAppreciation = Boolean(
    summary?.students.some((s) => Boolean(s.appreciation)),
  )

  const filteredStudents = useMemo(() => {
    const raw = summary?.students ?? []
    const q = studentSearch.trim().toLowerCase()
    const list = !q
      ? raw
      : raw.filter(
          (st) =>
            `${st.last_name} ${st.first_name}`.toLowerCase().includes(q) ||
            `${st.first_name} ${st.last_name}`.toLowerCase().includes(q) ||
            st.matricule.toLowerCase().includes(q),
        )
    if (!showRank) return list
    return list.slice().sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
  }, [summary?.students, studentSearch, showRank])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Mes classes</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Classes auxquelles vous êtes affecté, élèves et classements pour l’année scolaire en cours.
        </p>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex-1 max-w-md">
            <Input
              label="Rechercher une classe"
              placeholder="Nom de la classe..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <p className="text-xs text-[var(--color-text-muted)]">
            {totalCount} {totalCount > 1 ? 'classes assignées' : 'classe assignée'}
          </p>
        </CardContent>
      </Card>

      {query.isError && <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>}

      {query.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement de vos classes...
        </p>
      ) : classrooms.length === 0 ? (
        <EmptyState
          title="Aucune classe assignée"
          description="Aucune classe ne correspond à votre recherche ou aucune affectation n'est enregistrée."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {classrooms.map((classroom) => (
              <Card key={classroom.id} className="overflow-hidden">
                <div className="h-20 bg-sky-100 border-b border-[var(--color-border)] px-5 flex items-center justify-between">
                  <div>
                    <Badge variant="info">{classroom.level_name}</Badge>
                    <h2 className="mt-1 text-lg font-bold text-[var(--color-text)]">
                      {classroom.name}
                    </h2>
                  </div>
                  <Badge variant="neutral">{classroom.academic_year_label}</Badge>
                </div>
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-[var(--color-text-muted)]">Élèves</p>
                    <p className="text-base font-semibold text-[var(--color-text)]">
                      {classroom.students_count}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      size="sm"
                      variant={activeClassroom?.id === classroom.id ? 'primary' : 'secondary'}
                      onClick={() => setSelectedClassroomId(classroom.id)}
                    >
                      Classement
                    </Button>
                    <Link
                      to={`/classrooms/${classroom.id}`}
                      className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Consulter →
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Précédent
              </Button>
              <span className="text-xs text-[var(--color-text-muted)]">
                Page {page} sur {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Suivant
              </Button>
            </div>
          )}

          {activeClassroom && (
            <Card>
              <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>Liste et classement — {activeClassroom.name}</CardTitle>
                    {summary?.workflow_status && (
                      <WorkflowStatusBadge status={summary.workflow_status} />
                    )}
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    Colonnes rang, moyenne et appréciation activées lorsque fournies par l’API
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    label="Rechercher un élève"
                    placeholder="Nom, matricule..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                  {sequences.length > 0 && (
                    <div>
                      <label
                        htmlFor="my-classes-sequence"
                        className="block text-xs font-medium text-[var(--color-text)] mb-1"
                      >
                        Séquence
                      </label>
                      <select
                        id="my-classes-sequence"
                        value={effectiveSequenceId}
                        onChange={(e) => setSelectedSequenceId(e.target.value)}
                        className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
                      >
                        {sequences.map((seq) => (
                          <option key={seq.id} value={seq.id}>
                            Séquence {seq.number} (Trim. {seq.trimester})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent>
                {summaryQuery.isError ? (
                  <Alert variant="danger">{getHumanErrorMessage(summaryQuery.error)}</Alert>
                ) : summaryQuery.isLoading ? (
                  <p className="text-sm text-[var(--color-text-muted)]" role="status">
                    Chargement de la liste des élèves...
                  </p>
                ) : filteredStudents.length === 0 ? (
                  <EmptyState
                    title="Aucun élève affiché"
                    description="Aucun élève ne correspond à la recherche dans cette classe."
                  />
                ) : (
                  <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                        <tr>
                          <th scope="col" className="py-2 pr-3">Élève</th>
                          {showRank && (
                            <th scope="col" className="py-2 pr-3 text-center">Rang</th>
                          )}
                          {showAverage && (
                            <th scope="col" className="py-2 pr-3 text-right">Moyenne</th>
                          )}
                          {showAppreciation && (
                            <th scope="col" className="py-2 pr-3">Appréciation</th>
                          )}
                          <th scope="col" className="py-2 text-right">Matières notées</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {filteredStudents.map((st) => (
                          <tr key={st.student_id}>
                            <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                              <Link
                                to={`/students/${st.student_id}`}
                                className="hover:text-[var(--color-primary)] hover:underline"
                              >
                                {st.last_name} {st.first_name}
                              </Link>{' '}
                              <span className="text-xs font-normal text-[var(--color-text-muted)]">
                                ({st.matricule})
                              </span>
                            </th>
                            {showRank && (
                              <td className="py-2 pr-3 text-center font-semibold">
                                {st.rank !== null && st.rank !== undefined ? `#${st.rank}` : '—'}
                              </td>
                            )}
                            {showAverage && (
                              <td className="py-2 pr-3 text-right font-semibold">
                                {st.average !== null && st.average !== undefined
                                  ? `${formatGradeNumber(st.average)} / 20`
                                  : '—'}
                              </td>
                            )}
                            {showAppreciation && (
                              <td className="py-2 pr-3">
                                {st.appreciation ? (
                                  <Badge
                                    variant={(st.average ?? 0) >= passThreshold ? 'success' : 'warning'}
                                  >
                                    {st.appreciation}
                                  </Badge>
                                ) : (
                                  '—'
                                )}
                              </td>
                            )}
                            <td className="py-2 text-right text-xs text-[var(--color-text-muted)]">
                              {st.graded_subjects_count} / {st.total_subjects_count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
