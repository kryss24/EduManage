import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { LanguageSection, TeacherDto } from '../../api/types/teachersSubjects'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Badge,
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
import { useClassroomsQuery } from '../academics/hooks'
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
              Importer (Excel)
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingTeacher(null)
                setFormOpen(true)
              }}
            >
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

            <Badge variant="neutral">
              {totalCount} résultat{totalCount > 1 ? 's' : ''}
            </Badge>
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
              <thead className="bg-[var(--color-surface-muted)] text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Enseignant
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Classes
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Section
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    E-mail
                  </th>
                  {showSalaryColumn && (
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Salaire mensuel
                    </th>
                  )}
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {teachers.map((teacher) => (
                  <tr key={teacher.id} className="hover:bg-[var(--color-bg)]">
                    <th scope="row" className="px-4 py-3">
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
                            <Badge variant="neutral" className="ml-2">
                              Inactif
                            </Badge>
                          )}
                        </div>
                      </div>
                    </th>
                    <td className="px-4 py-3">
                      {teacher.assignments.length === 0 ? (
                        <span className="text-xs text-[var(--color-text-muted)]">Aucune classe</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {teacher.assignments.map((a) => (
                            <Badge key={a.id} variant="neutral">
                              {a.classroom_name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={teacher.language_section === 'FR' ? 'info' : 'success'}>
                        {SECTION_LABELS[teacher.language_section]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-muted)]">{teacher.email}</td>
                    {showSalaryColumn && (
                      <td className="px-4 py-3 font-medium text-[var(--color-text)]">
                        {teacher.monthly_salary !== undefined && teacher.monthly_salary !== null
                          ? formatMoney(teacher.monthly_salary)
                          : 'Non défini'}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/teachers/${teacher.id}`}
                          className="text-xs font-medium text-[var(--color-primary)] hover:underline px-2 py-1"
                        >
                          Voir
                        </Link>
                        {canWrite && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              aria-label={`Modifier ${teacher.first_name} ${teacher.last_name}`}
                              onClick={() => {
                                setEditingTeacher(teacher)
                                setFormOpen(true)
                              }}
                            >
                              Modifier
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              aria-label={`Supprimer ${teacher.first_name} ${teacher.last_name}`}
                              onClick={() => {
                                setDeleteError(null)
                                setDeleteTarget(teacher)
                              }}
                            >
                              Supprimer
                            </Button>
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
