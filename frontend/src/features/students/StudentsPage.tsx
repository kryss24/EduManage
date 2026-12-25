import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { StudentListItemDto } from '../../api/types/students'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ExcelImportModal,
  PaginationBar,
  runBatchImport,
} from '../../components/ui'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery, useYearsQuery } from '../academics/hooks'
import { useNotebookColor } from '../academics/useNotebookColor'
import { buildStudentsExcelTemplate, parseStudentImportRow } from './excelTemplate'
import { useStudentMutations, useStudentsQuery } from './hooks'
import { StudentFormModal } from './StudentFormModal'
import { StudentPhotoModal } from './StudentPhotoModal'
import { PAGE_SIZE } from './pageSize'
import { StudentsHeader } from './StudentsHeader'
import { StudentsFilters } from './StudentsFilters'
import { StudentsTable } from './StudentsTable'
import { DeleteStudentModal } from './DeleteStudentModal'

export function StudentsPage() {
  const { user, permissions, effectiveSchoolId } = useAuth()
  const { activeYear } = useAcademicContext()
  const [searchParams] = useSearchParams()

  const canWrite = hasFeatureAccess(permissions, 'students', 'A')

  const [search, setSearch] = useState('')
  const [classroomFilter, setClassroomFilter] = useState(searchParams.get('classroom') ?? '')
  const [yearFilter, setYearFilter] = useState(activeYear?.id ?? '')
  const [page, setPage] = useState(1)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<StudentListItemDto | null>(null)
  const [photoTarget, setPhotoTarget] = useState<StudentListItemDto | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StudentListItemDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const effectiveYearId = yearFilter || activeYear?.id || ''

  const yearsQuery = useYearsQuery({ page_size: 50 })
  const classroomsQuery = useClassroomsQuery({
    academic_year: effectiveYearId || undefined,
    page_size: 100,
  })
  const studentsQuery = useStudentsQuery({
    page,
    page_size: PAGE_SIZE,
    search: search.trim() || undefined,
    classroom: classroomFilter || undefined,
    academic_year: effectiveYearId || undefined,
    ordering: 'last_name',
  })

  const { createStudent, deleteStudent } = useStudentMutations()
  const getNotebookColor = useNotebookColor()

  if (user?.role === 'SUPER_ADMIN' && !effectiveSchoolId) {
    return (
      <Alert variant="info" title="Sélection d'école requise">
        Sélectionnez une école dans la barre supérieure pour consulter les élèves.
      </Alert>
    )
  }

  const years = yearsQuery.data?.results ?? []
  const classrooms = classroomsQuery.data?.results ?? []
  const students = studentsQuery.data?.results ?? []
  const totalCount = studentsQuery.data?.count ?? 0

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    try {
      await deleteStudent.mutateAsync(deleteTarget.id)
      setFeedback(`L'élève ${deleteTarget.first_name} ${deleteTarget.last_name} a été supprimé.`)
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <StudentsHeader
        canWrite={canWrite}
        setImportOpen={setImportOpen}
        setEditingStudent={setEditingStudent}
        setFormOpen={setFormOpen}
      />

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <StudentsFilters
        search={search}
        setSearch={setSearch}
        setPage={setPage}
        classroomFilter={classroomFilter}
        setClassroomFilter={setClassroomFilter}
        classrooms={classrooms}
        effectiveYearId={effectiveYearId}
        setYearFilter={setYearFilter}
        years={years}
        totalCount={totalCount}
      />

      {studentsQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des élèves...
        </p>
      ) : studentsQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(studentsQuery.error)}</Alert>
      ) : students.length === 0 ? (
        <EmptyState
          title="Aucun élève trouvé"
          description="Ajustez vos filtres ou inscrivez un nouvel élève."
          action={
            canWrite ? (
              <Button
                type="button"
                onClick={() => {
                  setEditingStudent(null)
                  setFormOpen(true)
                }}
              >
                Ajouter un élève
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <StudentsTable
            students={students}
            page={page}
            getNotebookColor={getNotebookColor}
            classrooms={classrooms}
            canWrite={canWrite}
            setPhotoTarget={setPhotoTarget}
            setEditingStudent={setEditingStudent}
            setFormOpen={setFormOpen}
            setDeleteError={setDeleteError}
            setDeleteTarget={setDeleteTarget}
          />
          <PaginationBar
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={totalCount}
            hasNext={Boolean(studentsQuery.data?.next)}
            hasPrevious={Boolean(studentsQuery.data?.previous)}
            onPageChange={setPage}
          />
        </Card>
      )}

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des élèves (Excel)"
        description="Inscrivez plusieurs élèves et leurs responsables légaux à partir du modèle Excel."
        template={buildStudentsExcelTemplate(classrooms)}
        parseRow={(values, rowNumber) => parseStudentImportRow(values, rowNumber, classrooms)}
        importRows={(rows) => runBatchImport(rows, (payload) => createStudent.mutateAsync(payload))}
        onCompleted={(count) =>
          setFeedback(`${count} élève${count > 1 ? 's inscrits' : ' inscrit'} avec succès.`)
        }
      />

      <StudentFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        student={editingStudent}
        classrooms={classrooms}
        defaultClassroomId={classroomFilter}
        onSaved={(msg) => setFeedback(msg)}
      />

      <StudentPhotoModal
        isOpen={Boolean(photoTarget)}
        onClose={() => setPhotoTarget(null)}
        student={photoTarget}
        onUpdated={(msg) => setFeedback(msg)}
      />

      <DeleteStudentModal
        deleteTarget={deleteTarget}
        setDeleteTarget={setDeleteTarget}
        deleteStudent={deleteStudent}
        handleConfirmDelete={handleConfirmDelete}
        deleteError={deleteError}
      />
    </div>
  )
}
