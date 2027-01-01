import { useMemo, useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { Alert, Button, Card, CardContent, EmptyState, Input } from '../../components/ui'
import { useClassroomGradesSummaryQuery } from '../grades/hooks'
import { useAcademicContext } from './academicContextStore'
import { useClassroomsQuery } from './hooks'
import { usePassThreshold } from '../settings/schoolSettingsHooks'
import { MyClassesGrid } from './MyClassesGrid'
import { MyClassStudentsCard } from './MyClassStudentsCard'

export function MyClassesPage() {
  const passThreshold = usePassThreshold()
  const { activeYear, sequences, currentSequence } = useAcademicContext()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedClassroomId, setSelectedClassroomId] = useState('')
  const [selectedSequenceId, setSelectedSequenceId] = useState('')
  const [studentSearch, setStudentSearch] = useState('')

  const query = useClassroomsQuery({
    page,
    page_size: 12,
    search: search.trim() || undefined,
    academic_year: activeYear?.id,
    ordering: 'level__order',
  })

  const classrooms = useMemo(() => query.data?.results ?? [], [query.data?.results])
  const totalCount = query.data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / 12))

  const activeClassroom = classrooms.find((c) => c.id === selectedClassroomId) ?? classrooms[0]
  const effectiveSequenceId = selectedSequenceId || currentSequence?.id || sequences[0]?.id || ''

  const summaryQuery = useClassroomGradesSummaryQuery(
    activeClassroom?.id,
    effectiveSequenceId || undefined,
    Boolean(activeClassroom?.id && effectiveSequenceId),
  )

  const summary = summaryQuery.data
  const showRank = Boolean(summary?.students.some((s) => s.rank !== undefined && s.rank !== null))
  const showAverage = Boolean(
    summary?.students.some((s) => s.average !== undefined && s.average !== null),
  )
  const showAppreciation = Boolean(summary?.students.some((s) => Boolean(s.appreciation)))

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
          Classes auxquelles vous êtes affecté, élèves et classements pour l’année scolaire en
          cours.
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
          <MyClassesGrid
            classrooms={classrooms}
            activeClassroom={activeClassroom}
            setSelectedClassroomId={setSelectedClassroomId}
          />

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
            <MyClassStudentsCard
              activeClassroom={activeClassroom}
              summary={summary}
              studentSearch={studentSearch}
              setStudentSearch={setStudentSearch}
              sequences={sequences}
              effectiveSequenceId={effectiveSequenceId}
              setSelectedSequenceId={setSelectedSequenceId}
              summaryQuery={summaryQuery}
              filteredStudents={filteredStudents}
              showRank={showRank}
              showAverage={showAverage}
              showAppreciation={showAppreciation}
              passThreshold={passThreshold}
            />
          )}
        </>
      )}
    </div>
  )
}
