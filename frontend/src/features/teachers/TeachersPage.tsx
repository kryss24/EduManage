import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { LanguageSection, TeacherDto } from '../../api/types/teachersSubjects'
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
import { formatMoney, SECTION_LABELS } from '../../utils/formatters'
import { useAcademicContext } from '../academics/academicContextStore'
import { ClassroomLabel } from '../academics/ClassroomLabel'
import { useClassroomsQuery } from '../academics/hooks'
import { useNotebookColor } from '../academics/useNotebookColor'
import { buildTeachersExcelTemplate, parseTeacherImportRow } from './excelTemplate'
import { useTeacherMutations, useTeachersQuery } from './hooks'
import { TeacherFormModal } from './TeacherFormModal'

const PAGE_SIZE = 10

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
      setFeedback(`L'enseignant ${deleteTarget.first_name} ${deleteTarget.last_name} a été supprimé.`)
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des enseignants</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Équipe pédagogique bilingue, sections FR/EN et affectations par classe.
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
                setEditingTeacher(null)
                setFormOpen(true)
              }}
            >
              <ActionIcon name="add" />
              Ajouter un enseignant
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
                aria-label="Rechercher un enseignant"
                leftIcon={<ActionIcon name="search" className="w-5 h-5" />}
                placeholder="Nom, prénom, e-mail ou téléphone..."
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
              aria-label="Filtrer par section linguistique"
              value={sectionFilter}
              onChange={(e) => {
                setSectionFilter(e.target.value as '' | LanguageSection)
                setPage(1)
              }}
              className="border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Toutes les sections</option>
              <option value="FR">Français (FR)</option>
              <option value="EN">Anglais (EN)</option>
            </select>

            <p className="text-sm text-[var(--color-text-muted)]">
              {totalCount} résultat{totalCount > 1 ? 's' : ''}
            </p>
          </div>
        </CardContent>
      </Card>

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
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des enseignants">
            <table className="w-full text-sm text-left">
              <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
                <tr>
                  <th scope="col" className="w-12 px-2 py-3 text-right font-normal border-r-2 border-[var(--color-accent)]/55">
                    N°
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Enseignant
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Classes
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Section
                  </th>
                  {showSalaryColumn && (
                    <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                      Salaire mensuel
                    </th>
                  )}
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-ruling)]">
                {teachers.map((teacher, index) => (
                  <tr key={teacher.id} className="hover:bg-[var(--color-bg)]">
                    <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                      {(page - 1) * PAGE_SIZE + index + 1}
                    </td>
                    <th scope="row" className="px-4 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <PersonAvatar
                          firstName={teacher.first_name}
                          lastName={teacher.last_name}
                        />
                        <div>
                          <Link
                            to={`/teachers/${teacher.id}`}
                            className="font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                          >
                            {teacher.last_name} {teacher.first_name}
                          </Link>
                          {!teacher.is_active && (
                            <span className="ml-2 text-xs font-normal text-[var(--color-text-muted)]">
                              Inactif
                            </span>
                          )}
                          <div className="text-xs font-normal text-[var(--color-text-muted)]">
                            {teacher.email}
                          </div>
                        </div>
                      </div>
                    </th>
                    <td className="px-4 py-3">
                      {teacher.assignments.length === 0 ? (
                        <span className="text-xs text-[var(--color-text-muted)]">Aucune classe</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {teacher.assignments.map((a) => (
                            <ClassroomLabel
                              key={a.id}
                              name={a.classroom_name}
                              color={getNotebookColor(
                                classrooms.find((c) => c.id === a.classroom)?.level,
                              )}
                            />
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-muted)]">
                      <span
                        aria-hidden="true"
                        className="mr-2 inline-block rounded border border-[var(--color-border)] px-1.5 py-0.5 text-xs font-semibold text-[var(--color-brand-navy)]"
                      >
                        {teacher.language_section}
                      </span>
                      {SECTION_LABELS[teacher.language_section]}
                    </td>
                    {showSalaryColumn && (
                      <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                        {teacher.monthly_salary !== undefined && teacher.monthly_salary !== null ? (
                          <span className="font-medium text-[var(--color-text)]">
                            {formatMoney(teacher.monthly_salary)}
                          </span>
                        ) : (
                          <span className="text-[var(--color-text-muted)]">Non défini</span>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-3">
                        <Link
                          to={`/teachers/${teacher.id}`}
                          className="text-action text-[var(--color-primary)]"
                        >
                          Voir
                        </Link>
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              className="text-action text-[var(--color-action)]"
                              aria-label={`Modifier ${teacher.first_name} ${teacher.last_name}`}
                              onClick={() => {
                                setEditingTeacher(teacher)
                                setFormOpen(true)
                              }}
                            >
                              Modifier
                            </button>
                            <button
                              type="button"
                              className="text-action text-[var(--color-danger)]"
                              aria-label={`Supprimer ${teacher.first_name} ${teacher.last_name}`}
                              onClick={() => {
                                setDeleteError(null)
                                setDeleteTarget(teacher)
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

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Supprimer l'enseignant"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deleteTeacher.isPending}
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
            Voulez-vous supprimer{' '}
            <strong>
              {deleteTarget?.first_name} {deleteTarget?.last_name}
            </strong>{' '}
            ? Cette action est refusée si l’enseignant est encore affecté à des classes ou des
            matières.
          </p>
        </div>
      </Modal>
    </div>
  )
}
