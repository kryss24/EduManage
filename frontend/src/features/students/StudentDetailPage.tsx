import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { hasFeatureAccess, useAuth } from '../../auth'
import { Alert } from '../../components/ui'
import { PupilCardSection } from '../badges/PupilCardSection'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { useStudentReportCardDownload } from '../documents/useDocumentDownloads'
import { useStudentGradesQuery } from '../grades/hooks'
import { useSubjectsQuery } from '../subjects/hooks'
import { useStudentMutations, useStudentQuery } from './hooks'
import { StudentFormModal } from './StudentFormModal'
import { StudentPhotoModal } from './StudentPhotoModal'
import { usePassThreshold } from '../settings/schoolSettingsHooks'
import { useGuardianForm } from './useGuardianForm'
import { StudentHeader } from './StudentHeader'
import { StudentIdentityCard } from './StudentIdentityCard'
import { StudentGuardiansCard } from './StudentGuardiansCard'
import { StudentGradesCard } from './StudentGradesCard'
import { StudentGradesTrend } from './StudentGradesTrend'
import { AttachGuardianModal } from './AttachGuardianModal'

export function StudentDetailPage() {
  const passThreshold = usePassThreshold()
  const { activeYear, sequences } = useAcademicContext()
  const { id } = useParams<{ id: string }>()
  const { permissions } = useAuth()
  const canWrite = hasFeatureAccess(permissions, 'students', 'A')
  const canDownloadReportCard = hasFeatureAccess(permissions, 'report_cards', 'L')
  const reportCardDownload = useStudentReportCardDownload()

  const studentQuery = useStudentQuery(id)
  const classroomsQuery = useClassroomsQuery({ academic_year: activeYear?.id, page_size: 100 })
  const [feedback, setFeedback] = useState<string | null>(null)
  const [guardianError, setGuardianError] = useState<string | null>(null)

  const [editOpen, setEditOpen] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [gradeSubjectId, setGradeSubjectId] = useState('')
  const [gradeSequenceId, setGradeSequenceId] = useState('')
  const { attachGuardian, detachGuardian } = useStudentMutations()
  const studentClassroomId = studentQuery.data?.current_enrollment?.classroom
  const studentSubjectsQuery = useSubjectsQuery(
    studentClassroomId ? { classroom: studentClassroomId, page_size: 100 } : {},
    Boolean(studentClassroomId),
  )
  const studentGradesQuery = useStudentGradesQuery(id, {
    academic_year: activeYear?.id,
    subject: gradeSubjectId || undefined,
    sequence: gradeSequenceId || undefined,
  })
  const student = studentQuery.data
  const guardianForm = useGuardianForm({
    canWrite,
    student,
    setGuardianError,
    attachGuardian,
    setFeedback,
  })

  if (studentQuery.isLoading) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]" role="status">
        Chargement de la fiche élève...
      </p>
    )
  }

  if (studentQuery.isError || !student) {
    return (
      <div className="space-y-4">
        <Link
          to="/students"
          className="text-sm font-medium text-[var(--color-primary)] hover:underline"
        >
          ← Retour aux élèves
        </Link>
        <Alert variant="danger">
          {studentQuery.error ? getHumanErrorMessage(studentQuery.error) : 'Élève introuvable.'}
        </Alert>
      </div>
    )
  }

  const handleDetachGuardian = async (guardianId: string) => {
    setGuardianError(null)
    try {
      await detachGuardian.mutateAsync({ studentId: student.id, guardianId })
      setFeedback('Le tuteur a été détaché de la fiche élève.')
    } catch (err) {
      setGuardianError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <StudentHeader
        student={student}
        canWrite={canWrite}
        setPhotoOpen={setPhotoOpen}
        setEditOpen={setEditOpen}
      />

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}
      {guardianError && (
        <Alert variant="danger" onClose={() => setGuardianError(null)}>
          {guardianError}
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <StudentIdentityCard student={student} />

        <StudentGuardiansCard
          canWrite={canWrite}
          setGuardianError={setGuardianError}
          guardianForm={guardianForm}
          student={student}
          detachGuardian={detachGuardian}
          handleDetachGuardian={handleDetachGuardian}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <StudentGradesCard
          passThreshold={passThreshold}
          studentGradesQuery={studentGradesQuery}
          canDownloadReportCard={canDownloadReportCard}
          sequences={sequences}
          id={id}
          reportCardDownload={reportCardDownload}
          gradeSequenceId={gradeSequenceId}
          gradeSubjectId={gradeSubjectId}
          setGradeSubjectId={setGradeSubjectId}
          studentSubjectsQuery={studentSubjectsQuery}
          setGradeSequenceId={setGradeSequenceId}
        />

        <StudentGradesTrend
          studentGradesQuery={studentGradesQuery}
          gradeSubjectId={gradeSubjectId}
          student={student}
        />
      </div>

      {canWrite && <PupilCardSection student={student} />}

      <StudentFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        student={student}
        classrooms={classroomsQuery.data?.results ?? []}
        onSaved={(msg) => setFeedback(msg)}
      />

      <StudentPhotoModal
        isOpen={photoOpen}
        onClose={() => setPhotoOpen(false)}
        student={student}
        onUpdated={(msg) => setFeedback(msg)}
      />

      <AttachGuardianModal
        guardianForm={guardianForm}
        guardianError={guardianError}
        attachGuardian={attachGuardian}
      />
    </div>
  )
}
