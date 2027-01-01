import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, DividerTabs } from '../../components/ui'
import { useAcademicContext } from '../academics/academicContextStore'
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
import { usePassThreshold } from '../settings/schoolSettingsHooks'
import { useGradesFilters } from './useGradesFilters'
import { GradesFilters } from './GradesFilters'
import { WorkflowStatusTable } from './WorkflowStatusTable'
import { SubjectStatusGroups } from './SubjectStatusGroups'
import { GradeRecordsTab } from './GradeRecordsTab'
import { useSubmitClassGrades } from './useSubmitClassGrades'

const currentClassrooms = (year: string | undefined) => ({
  academic_year: year,
  page_size: 100,
  ordering: 'level__order' as const,
})

export function GradesHubPage() {
  const passThreshold = usePassThreshold()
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
  const filters = useGradesFilters({ searchParams })

  const effectiveSequenceId = filters.sequenceId || currentSequence?.id || sequences[0]?.id || ''

  const classroomsQuery = useClassroomsQuery(currentClassrooms(activeYear?.id))
  const statusesQuery = useSubjectStatusesQuery(
    {
      classroom: filters.classroomId || undefined,
      sequence: effectiveSequenceId || undefined,
    },
    Boolean(effectiveSequenceId),
  )

  const workflowsQuery = useGradeWorkflowsQuery(
    {
      classroom: filters.classroomId || undefined,
      sequence: effectiveSequenceId || undefined,
    },
    Boolean(effectiveSequenceId) && activeTab === 'entry',
  )
  const { submitWorkflow } = useGradeWorkflowMutations()
  const submission = useSubmitClassGrades({ effectiveSequenceId, submitWorkflow })

  const recordsQuery = useGradeRecordsQuery(
    {
      page: filters.page,
      page_size: 20,
      classroom: filters.classroomId || undefined,
      subject: filters.subjectId || undefined,
      sequence: effectiveSequenceId || undefined,
      search: filters.search.trim() || undefined,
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
        {canAdminGrades && (
          <Link to="/grades/honor-rolls" className="text-action text-sm text-[var(--color-action)]">
            Tableaux d’honneur
          </Link>
        )}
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
          <GradesFilters
            filters={filters}
            isTeacher={isTeacher}
            classrooms={classrooms}
            activeYear={activeYear}
            effectiveSequenceId={effectiveSequenceId}
            sequences={sequences}
            currentSequence={currentSequence}
            activeTab={activeTab}
            subjectStatuses={subjectStatuses}
          />

          {activeTab === 'validation' && canAdminGrades ? (
            <GradeWorkflowAdminPanel
              classroomId={filters.classroomId}
              sequenceId={effectiveSequenceId}
            />
          ) : activeTab === 'entry' ? (
            <div className="space-y-4">
              {submission.submitFeedback && (
                <Alert variant="success" onClose={() => submission.setSubmitFeedback(null)}>
                  {submission.submitFeedback}
                </Alert>
              )}
              {submission.submitError && (
                <Alert
                  variant="danger"
                  onClose={() => {
                    submission.setSubmitError(null)
                    submission.setMissingItems([])
                  }}
                >
                  <p>{submission.submitError}</p>
                  {submission.missingItems.length > 0 && (
                    <ul className="mt-2 list-disc list-inside space-y-1 text-xs">
                      {submission.missingItems.map((m) => (
                        <li key={m.subject}>
                          <strong>{m.subject_name}</strong> ({m.teacher_name}) : {m.missing_count}{' '}
                          note(s) manquante(s) sur {m.total_students} —{' '}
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
                <WorkflowStatusTable
                  workflowItems={workflowItems}
                  getClassroomColor={getClassroomColor}
                  canSubmitGrades={canSubmitGrades}
                  submitWorkflow={submitWorkflow}
                  handleSubmitClassGrades={submission.handleSubmitClassGrades}
                />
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
              ) : statusGroups.length > 1 ? (
                <SubjectStatusGroups
                  statusGroups={statusGroups}
                  getClassroomColor={getClassroomColor}
                  effectiveSequenceId={effectiveSequenceId}
                />
              ) : (
                <SubjectCardsGrid
                  items={subjectStatuses}
                  sequenceId={effectiveSequenceId}
                  headingLevel="h3"
                />
              )}
            </div>
          ) : (
            <GradeRecordsTab
              recordsSummary={recordsSummary}
              passThreshold={passThreshold}
              totalRecords={totalRecords}
              recordsQuery={recordsQuery}
              records={records}
              getClassroomColor={getClassroomColor}
              filters={filters}
            />
          )}
        </div>
      </DividerTabs>
    </div>
  )
}
