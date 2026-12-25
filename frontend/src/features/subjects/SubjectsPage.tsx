import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { SubjectDto } from '../../api/types/teachersSubjects'
import { useAuth } from '../../auth'
import {
  Alert,
  Button,
  Card,
  EmptyState,
  ExcelImportModal,
  runBatchImport,
} from '../../components/ui'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { useNotebookColor } from '../academics/useNotebookColor'
import { useTeachersQuery } from '../teachers/hooks'
import { BulkSubjectsModal } from './BulkSubjectsModal'
import { buildSubjectsExcelTemplate, parseSubjectImportRow } from './excelTemplate'
import { groupSubjectsByName } from './groupSubjects'
import { useAllSubjectsQuery, useSubjectMutations } from './hooks'
import { useSubjectForm } from './useSubjectForm'
import { SubjectsHeader } from './SubjectsHeader'
import { SubjectCells } from './SubjectCells'
import { SubjectsFilters } from './SubjectsFilters'
import { SubjectsTable } from './SubjectsTable'
import { SubjectFormModal } from './SubjectFormModal'
import { DeleteSubjectModal } from './DeleteSubjectModal'
import { useInlineCoefficient } from './useInlineCoefficient'

export function SubjectsPage() {
  const { user, effectiveSchoolId } = useAuth()
  const { activeYear } = useAcademicContext()

  const [classroomFilter, setClassroomFilter] = useState('')
  const [search, setSearch] = useState('')
  const [openGroups, setOpenGroups] = useState<string[]>([])

  const [feedback, setFeedback] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<SubjectDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const getNotebookColor = useNotebookColor()
  const classroomsQuery = useClassroomsQuery({
    academic_year: activeYear?.id,
    page_size: 100,
    ordering: 'level__order',
  })
  const subjectsQuery = useAllSubjectsQuery({
    classroom: classroomFilter || undefined,
    academic_year: activeYear?.id,
    search: search.trim() || undefined,
    ordering: 'name',
  })
  const schoolTeachersQuery = useTeachersQuery(
    importOpen ? { is_active: true, page_size: 100 } : {},
  )

  const { createSubject, updateSubject, deleteSubject } = useSubjectMutations()
  const classrooms = classroomsQuery.data?.results ?? []
  const coefficients = useInlineCoefficient({ updateSubject, setFeedback })
  const form = useSubjectForm({
    classroomFilter,
    classrooms,
    updateSubject,
    setFeedback,
    createSubject,
  })

  if (user?.role === 'SUPER_ADMIN' && !effectiveSchoolId) {
    return (
      <Alert variant="info" title="Sélection d'école requise">
        Sélectionnez une école dans la barre supérieure pour gérer les matières.
      </Alert>
    )
  }

  const schoolTeachers = schoolTeachersQuery.data?.results ?? []
  const subjects = subjectsQuery.data ?? []
  const groups = groupSubjectsByName(
    subjects,
    classrooms.map((c) => c.id),
  )
  // Une classe filtrée n'a chaque matière qu'une fois : pas besoin de regrouper.
  const isGrouped = !classroomFilter
  const subjectsLabel = `${groups.length} matière${groups.length > 1 ? 's' : ''}`
  const classroomsCount = new Set(subjects.map((subject) => subject.classroom)).size

  const toggleGroup = (key: string) =>
    setOpenGroups((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    try {
      await deleteSubject.mutateAsync(deleteTarget.id)
      setFeedback(`La matière « ${deleteTarget.name} » a été supprimée.`)
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(getHumanErrorMessage(err))
    }
  }

  const saving = createSubject.isPending || updateSubject.isPending

  const renderSubjectCells = (subject: SubjectDto) => (
    <SubjectCells
      subject={subject}
      coefficients={coefficients}
      isSaving={updateSubject.isPending}
      onEdit={() => form.openEditModal(subject)}
      onDelete={() => {
        setDeleteError(null)
        setDeleteTarget(subject)
      }}
    />
  )

  return (
    <div className="space-y-6">
      <SubjectsHeader setImportOpen={setImportOpen} setBulkOpen={setBulkOpen} form={form} />

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}
      {coefficients.inlineError && (
        <Alert variant="danger" onClose={() => coefficients.setInlineError(null)}>
          {coefficients.inlineError}
        </Alert>
      )}

      <SubjectsFilters
        search={search}
        setSearch={setSearch}
        classroomFilter={classroomFilter}
        setClassroomFilter={setClassroomFilter}
        classrooms={classrooms}
        subjectsLabel={subjectsLabel}
      />

      {subjectsQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des matières...
        </p>
      ) : subjectsQuery.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(subjectsQuery.error)}</Alert>
      ) : subjects.length === 0 ? (
        <EmptyState
          title="Aucune matière trouvée"
          description="Ajoutez une matière individuellement ou utilisez l'ajout groupé par classe."
          action={
            <Button type="button" onClick={() => setBulkOpen(true)}>
              Ajout groupé
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Liste des matières"
          >
            <SubjectsTable
              isGrouped={isGrouped}
              subjects={subjects}
              renderSubjectCells={renderSubjectCells}
              groups={groups}
              openGroups={openGroups}
              getNotebookColor={getNotebookColor}
              classrooms={classrooms}
              toggleGroup={toggleGroup}
            />
          </div>
          <p className="border-t border-[var(--color-ruling)] px-4 py-3 text-xs text-[var(--color-text-muted)]">
            {subjectsLabel}
            {isGrouped && ` dans ${classroomsCount} classe${classroomsCount > 1 ? 's' : ''}`}
          </p>
        </Card>
      )}

      <SubjectFormModal form={form} classrooms={classrooms} saving={saving} />

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des matières (Excel)"
        description="Associez en masse des matières, coefficients et enseignants à vos classes."
        template={buildSubjectsExcelTemplate(classrooms, schoolTeachers)}
        parseRow={(values, rowNumber) =>
          parseSubjectImportRow(values, rowNumber, classrooms, schoolTeachers)
        }
        importRows={(rows) => runBatchImport(rows, (payload) => createSubject.mutateAsync(payload))}
        onCompleted={(count) =>
          setFeedback(`${count} matière${count > 1 ? 's importées' : ' importée'} avec succès.`)
        }
      />

      <BulkSubjectsModal
        isOpen={bulkOpen}
        onClose={() => setBulkOpen(false)}
        classrooms={classrooms}
        defaultClassroomId={classroomFilter}
        onSaved={(msg) => setFeedback(msg)}
      />

      <DeleteSubjectModal
        deleteTarget={deleteTarget}
        setDeleteTarget={setDeleteTarget}
        deleteSubject={deleteSubject}
        handleConfirmDelete={handleConfirmDelete}
        deleteError={deleteError}
      />
    </div>
  )
}
