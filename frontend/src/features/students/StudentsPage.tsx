import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { StudentListItemDto } from '../../api/types/students'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  ActionIcon,
  Alert,
  Button,
  Card,
  CardContent,
  EmptyState,
  ExcelImportModal,
  Input,
  Modal,
  PaginationBar,
  PersonAvatar,
  runBatchImport,
} from '../../components/ui'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery, useYearsQuery } from '../academics/hooks'
import { useNotebookColor } from '../academics/useNotebookColor'
import { buildStudentsExcelTemplate, parseStudentImportRow } from './excelTemplate'
import { useStudentMutations, useStudentsQuery } from './hooks'
import { StudentFormModal } from './StudentFormModal'
import { StudentPhotoModal } from './StudentPhotoModal'

const PAGE_SIZE = 10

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des élèves</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Répertoire des élèves, inscriptions par classe et coordonnées des tuteurs.
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
              <ActionIcon name="import" />
              Importer (Excel)
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingStudent(null)
                setFormOpen(true)
              }}
            >
              <ActionIcon name="add" />
              Ajouter un élève
            </Button>
          </div>
        )}
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-52">
              <Input
                aria-label="Rechercher un élève"
                leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
                placeholder="Nom, prénom, matricule ou téléphone du tuteur..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
              />
            </div>

            <select
              aria-label="Filtrer par classe"
              value={classroomFilter}
              onChange={(e) => {
                setClassroomFilter(e.target.value)
                setPage(1)
              }}
              className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Toutes les classes</option>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par année scolaire"
              value={effectiveYearId}
              onChange={(e) => {
                setYearFilter(e.target.value)
                setClassroomFilter('')
                setPage(1)
              }}
              className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Année active</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label} {y.is_active ? '(active)' : ''}
                </option>
              ))}
            </select>

            <p className="text-sm text-[var(--color-text-muted)]">
              {totalCount} résultat{totalCount > 1 ? 's' : ''}
            </p>
          </div>
        </CardContent>
      </Card>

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
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des élèves">
            <table className="w-full text-sm text-left">
              <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                <tr>
                  <th scope="col" className="w-12 px-2 py-3 text-right font-normal border-r-2 border-[var(--color-accent)]/55">
                    N°
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Élève
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Classe
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Année
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-ruling)]">
                {students.map((student, index) => (
                  <tr key={student.id} className="hover:bg-[var(--color-bg)]">
                    <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                      {(page - 1) * PAGE_SIZE + index + 1}
                    </td>
                    <th scope="row" className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <PersonAvatar
                          firstName={student.first_name}
                          lastName={student.last_name}
                          photoUrl={student.photo_url}
                        />
                        <div className="sm:flex sm:items-baseline sm:gap-2">
                          <Link
                            to={`/students/${student.id}`}
                            className="font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                          >
                            {student.last_name} {student.first_name}
                          </Link>
                          <div className="text-xs font-normal text-[var(--color-text-muted)]">
                            {student.matricule}
                          </div>
                        </div>
                      </div>
                    </th>
                    <td className="px-4 py-3">
                      {student.current_enrollment ? (
                        <span
                          className="inline-block align-middle whitespace-nowrap rounded pl-3 pr-2 py-0.5 text-xs font-semibold text-white bg-[linear-gradient(to_right,rgb(0_0_0/0.28)_0_4px,transparent_4px)]"
                          style={{
                            backgroundColor: getNotebookColor(
                              classrooms.find((c) => c.id === student.current_enrollment?.classroom)
                                ?.level,
                            ),
                          }}
                        >
                          {student.current_enrollment.classroom_name}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--color-text-muted)]">Non inscrit</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-muted)]">
                      {student.current_enrollment?.academic_year_label ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-3">
                        <Link
                          to={`/students/${student.id}`}
                          className="text-action text-[var(--color-primary)]"
                        >
                          Voir
                        </Link>
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              className="text-action text-[var(--color-action)]"
                              aria-label={`Photo de ${student.first_name} ${student.last_name}`}
                              onClick={() => setPhotoTarget(student)}
                            >
                              Photo
                            </button>
                            <button
                              type="button"
                              className="text-action text-[var(--color-action)]"
                              aria-label={`Modifier ${student.first_name} ${student.last_name}`}
                              onClick={() => {
                                setEditingStudent(student)
                                setFormOpen(true)
                              }}
                            >
                              Modifier
                            </button>
                            <button
                              type="button"
                              className="text-action text-[var(--color-danger)]"
                              aria-label={`Supprimer ${student.first_name} ${student.last_name}`}
                              onClick={() => {
                                setDeleteError(null)
                                setDeleteTarget(student)
                              }}
                            >
                              Supprimer
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Supprimer l'élève"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deleteStudent.isPending}
              onClick={handleConfirmDelete}
            >
              Confirmer la suppression
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          {deleteError && <Alert variant="danger">{deleteError}</Alert>}
          <p className="text-[var(--color-text-muted)]">
            Voulez-vous supprimer le dossier de{' '}
            <strong>
              {deleteTarget?.first_name} {deleteTarget?.last_name}
            </strong>{' '}
            ({deleteTarget?.matricule}) ? Cette action est impossible si des notes ou paiements
            y sont déjà associés.
          </p>
        </div>
      </Modal>
    </div>
  )
}
