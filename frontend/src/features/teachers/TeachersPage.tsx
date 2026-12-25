import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { LanguageSection, TeacherDto } from '../../api/types/teachersSubjects'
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
import { useClassroomsQuery } from '../academics/hooks'
import { useNotebookColor } from '../academics/useNotebookColor'
import { buildTeachersExcelTemplate, parseTeacherImportRow } from './excelTemplate'
import { useTeacherMutations, useTeachersQuery } from './hooks'
import { TeacherFormModal } from './TeacherFormModal'
import { PAGE_SIZE } from './pageSize'
import { TeachersHeader } from './TeachersHeader'
import { TeachersFilters } from './TeachersFilters'
import { TeachersTable } from './TeachersTable'
import { DeleteTeacherModal } from './DeleteTeacherModal'

export function TeachersPage() {
  const { user, permissions, effectiveSchoolId } = useAuth()
  const { activeYear } = useAcademicContext()
  const canWrite = hasFeatureAccess(permissions, 'teachers', 'A')
  const canSetSalary =
    user?.role === 'SUPER_ADMIN' || user?.role === 'SCHOOL_ADMIN' || user?.role === 'CASHIER'

  const [search, setSearch] = useState('')
  const [classroomFilter, setClassroomFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState<'' | LanguageSection>('')
  const [page, setPage] = useState(1)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editingTeacher, setEditingTeacher] = useState<TeacherDto | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TeacherDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const getNotebookColor = useNotebookColor()
  const classroomsQuery = useClassroomsQuery({
    academic_year: activeYear?.id,
    page_size: 100,
  })

  const teachersQuery = useTeachersQuery({
    page,
    page_size: PAGE_SIZE,
    search: search.trim() || undefined,
    classroom: classroomFilter || undefined,
    language_section: sectionFilter || undefined,
    ordering: 'last_name',
  })

  const { createTeacher, deleteTeacher } = useTeacherMutations()

  if (user?.role === 'SUPER_ADMIN' && !effectiveSchoolId) {
    return (
      <Alert variant="info" title="Sélection d'école requise">
        Sélectionnez une école dans la barre supérieure pour consulter les enseignants.
      </Alert>
    )
  }

  const classrooms = classroomsQuery.data?.results ?? []
  const teachers = teachersQuery.data?.results ?? []
  const totalCount = teachersQuery.data?.count ?? 0
  const showSalaryColumn = teachers.some((t) => t.monthly_salary !== undefined)

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    try {
      await deleteTeacher.mutateAsync(deleteTarget.id)
      setFeedback(
        `L'enseignant ${deleteTarget.first_name} ${deleteTarget.last_name} a été supprimé.`,
      )
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <TeachersHeader
        canWrite={canWrite}
        setImportOpen={setImportOpen}
        setEditingTeacher={setEditingTeacher}
        setFormOpen={setFormOpen}
      />

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <TeachersFilters
        search={search}
        setSearch={setSearch}
        setPage={setPage}
        classroomFilter={classroomFilter}
        setClassroomFilter={setClassroomFilter}
        classrooms={classrooms}
        sectionFilter={sectionFilter}
        setSectionFilter={setSectionFilter}
        totalCount={totalCount}
      />

      {teachersQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des enseignants...
        </p>
      ) : teachersQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(teachersQuery.error)}</Alert>
      ) : teachers.length === 0 ? (
        <EmptyState
          title="Aucun enseignant trouvé"
          description="Ajustez vos filtres ou ajoutez un nouvel enseignant."
          action={
            canWrite ? (
              <Button
                type="button"
                onClick={() => {
                  setEditingTeacher(null)
                  setFormOpen(true)
                }}
              >
                Ajouter un enseignant
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TeachersTable
            showSalaryColumn={showSalaryColumn}
            teachers={teachers}
            page={page}
            getNotebookColor={getNotebookColor}
            classrooms={classrooms}
            canWrite={canWrite}
            setEditingTeacher={setEditingTeacher}
            setFormOpen={setFormOpen}
            setDeleteError={setDeleteError}
            setDeleteTarget={setDeleteTarget}
          />
          <PaginationBar
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={totalCount}
            hasNext={Boolean(teachersQuery.data?.next)}
            hasPrevious={Boolean(teachersQuery.data?.previous)}
            onPageChange={setPage}
          />
        </Card>
      )}

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des enseignants (Excel)"
        description="Importez votre équipe pédagogique FR/EN et ses affectations de classes via le modèle Excel."
        template={buildTeachersExcelTemplate(classrooms, canSetSalary)}
        parseRow={(values, rowNumber) =>
          parseTeacherImportRow(values, rowNumber, classrooms, canSetSalary)
        }
        importRows={(rows) => runBatchImport(rows, (payload) => createTeacher.mutateAsync(payload))}
        onCompleted={(count) =>
          setFeedback(`${count} enseignant${count > 1 ? 's importés' : ' importé'} avec succès.`)
        }
      />

      <TeacherFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        teacher={editingTeacher}
        classrooms={classrooms}
        onSaved={(msg) => setFeedback(msg)}
      />

      <DeleteTeacherModal
        deleteTarget={deleteTarget}
        setDeleteTarget={setDeleteTarget}
        deleteTeacher={deleteTeacher}
        handleConfirmDelete={handleConfirmDelete}
        deleteError={deleteError}
      />
    </div>
  )
}
