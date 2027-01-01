import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert, Badge } from '../../components/ui'
import {
  useBatchReportCardsExport,
  useStudentReportCardDownload,
} from '../documents/useDocumentDownloads'
import { useClassroomGradesSummaryQuery, useSubjectStatusesQuery } from '../grades/hooks'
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
import { ClassroomStudentsCard } from './ClassroomStudentsCard'
import { VacantPosts } from '../newYear/VacantPosts'
import { ClassroomTeachersCard } from './ClassroomTeachersCard'
import { ClassroomSubjectsCard } from './ClassroomSubjectsCard'
import { ClassroomRankingCard } from './ClassroomRankingCard'
import { ClassroomTrends } from './ClassroomTrends'
import { AssignTeacherModal } from './AssignTeacherModal'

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
        <Link
          to={backPath}
          className="text-sm font-medium text-[var(--color-primary)] hover:underline"
        >
          ← Retour aux classes
        </Link>
        <Alert variant="danger">
          {classroomQuery.error
            ? getHumanErrorMessage(classroomQuery.error)
            : 'Classe introuvable.'}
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
        <Link
          to={backPath}
          className="text-sm font-medium text-[var(--color-primary)] hover:underline"
        >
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

      {canAdminClass && <VacantPosts classroom={classroom.id} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ClassroomStudentsCard
          canReadStudents={canReadStudents}
          classroom={classroom}
          studentsQuery={studentsQuery}
          enrolledStudents={enrolledStudents}
        />

        <ClassroomTeachersCard
          slotData={slotData}
          canAdminClass={canAdminClass}
          setAssignError={setAssignError}
          setAssignModalOpen={setAssignModalOpen}
          teachersSlotQuery={teachersSlotQuery}
          unassignTeacher={unassignTeacher}
          handleUnassign={handleUnassign}
        />

        <ClassroomSubjectsCard
          canAdminClass={canAdminClass}
          subjectsQuery={subjectsQuery}
          subjects={subjects}
        />

        <ClassroomRankingCard
          classroomGradesQuery={classroomGradesQuery}
          canDownloadReportCards={canDownloadReportCards}
          effectiveSequenceId={effectiveSequenceId}
          batchExport={batchExport}
          classroom={classroom}
          sequences={sequences}
          setSelectedSequenceId={setSelectedSequenceId}
          studentPdfDownload={studentPdfDownload}
          passThreshold={passThreshold}
        />
      </div>

      {canReadGrades && (
        <ClassroomTrends
          classroomGradesQuery={classroomGradesQuery}
          classroom={classroom}
          effectiveSequenceId={effectiveSequenceId}
          subjectStatusesQuery={subjectStatusesQuery}
        />
      )}

      <AssignTeacherModal
        assignModalOpen={assignModalOpen}
        setAssignModalOpen={setAssignModalOpen}
        classroom={classroom}
        handleAssignSubmit={handleAssignSubmit}
        assignError={assignError}
        selectedTeacherId={selectedTeacherId}
        setSelectedTeacherId={setSelectedTeacherId}
        availableTeachers={availableTeachers}
        assignTeacher={assignTeacher}
      />
    </div>
  )
}
