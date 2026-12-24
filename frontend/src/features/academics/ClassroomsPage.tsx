import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto } from '../../api/generated/schema'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Button,
  Card,
  CardContent,
  EmptyState,
  ExcelImportModal,
  Input,
  Modal,
  runBatchImport,
} from '../../components/ui'
import { useAcademicContext } from './academicContextStore'
import { buildClassroomsExcelTemplate, parseClassroomImportRow } from './excelTemplate'
import {
  useClassroomMutations,
  useClassroomsQuery,
  useLevelsQuery,
  useYearsQuery,
} from './hooks'

// Couvertures des cahiers, attribuées dans l'ordre des niveaux de l'établissement.
const NOTEBOOK_COLORS = ['#c2412d', '#1f6b48', '#0b4a9a', '#c97a16', '#5a4b94', '#0f6e7c']

export function ClassroomsPage() {
  const { user, permissions, effectiveSchoolId } = useAuth()
  const { activeYear } = useAcademicContext()
  const canManage = hasFeatureAccess(permissions, 'classrooms', 'E')

  const [search, setSearch] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [levelFilter, setLevelFilter] = useState('')
  const [page, setPage] = useState(1)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ClassroomDto | null>(null)
  const [name, setName] = useState('')
  const [levelId, setLevelId] = useState('')
  const [academicYearId, setAcademicYearId] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [deleteTarget, setDeleteTarget] = useState<ClassroomDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const yearsQuery = useYearsQuery({ page_size: 50, ordering: '-start_date' })
  const levelsQuery = useLevelsQuery({ page_size: 50, ordering: 'order' })
  const classroomsQuery = useClassroomsQuery({
    page,
    page_size: 12,
    search: search.trim() || undefined,
    academic_year: yearFilter || undefined,
    level: levelFilter || undefined,
    ordering: 'level__order',
  })

  const { createClassroom, updateClassroom, deleteClassroom } = useClassroomMutations()

  if (user?.role === 'SUPER_ADMIN' && !effectiveSchoolId) {
    return (
      <Alert variant="info" title="Sélection d'école requise">
        Sélectionnez une école dans la barre supérieure pour afficher et gérer ses classes.
      </Alert>
    )
  }

  const years = yearsQuery.data?.results ?? []
  const levels = levelsQuery.data?.results ?? []
  const getNotebookColor = (id: string) =>
    NOTEBOOK_COLORS[Math.max(0, levels.findIndex((l) => l.id === id)) % NOTEBOOK_COLORS.length]
  const classrooms = classroomsQuery.data?.results ?? []
  const totalCount = classroomsQuery.data?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / 12))

  const openCreateModal = () => {
    setEditing(null)
    setName('')
    setLevelId(levels[0]?.id ?? '')
    setAcademicYearId(activeYear?.id ?? years.find((y) => !y.is_archived)?.id ?? '')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEditModal = (classroom: ClassroomDto) => {
    setEditing(classroom)
    setName(classroom.name)
    setLevelId(classroom.level)
    setAcademicYearId(classroom.academic_year)
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})

    try {
      if (editing) {
        await updateClassroom.mutateAsync({
          id: editing.id,
          payload: { name: name.trim(), level: levelId },
        })
      } else {
        await createClassroom.mutateAsync({
          name: name.trim(),
          level: levelId,
          academic_year: academicYearId,
        })
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleteError(null)
    try {
      await deleteClassroom.mutateAsync(deleteTarget.id)
      setDeleteTarget(null)
    } catch (err) {
      setDeleteError(getHumanErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des classes</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Consultez, filtrez et administrez les classes de l’établissement.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
              Importer (Excel)
            </Button>
            <Button onClick={openCreateModal}>Ajouter une classe</Button>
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
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <Input
                label="Rechercher une classe"
                placeholder="Ex. CP1, CM2 B..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
              />
            </div>

            <div>
              <label
                htmlFor="filter-year"
                className="block text-sm font-medium text-[var(--color-text)] mb-1"
              >
                Année scolaire
              </label>
              <select
                id="filter-year"
                value={yearFilter}
                onChange={(e) => {
                  setYearFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg"
              >
                <option value="">Toutes les années</option>
                {years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-level"
                className="block text-sm font-medium text-[var(--color-text)] mb-1"
              >
                Niveau
              </label>
              <select
                id="filter-level"
                value={levelFilter}
                onChange={(e) => {
                  setLevelFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg"
              >
                <option value="">Tous les niveaux</option>
                {levels.map((level) => (
                  <option key={level.id} value={level.id}>
                    {level.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="mt-3 text-xs text-[var(--color-text-muted)]">
            {totalCount} {totalCount > 1 ? 'classes trouvées' : 'classe trouvée'}
          </p>
        </CardContent>
      </Card>

      {classroomsQuery.isError && (
        <Alert variant="danger">{getHumanErrorMessage(classroomsQuery.error)}</Alert>
      )}

      {classroomsQuery.isLoading ? (
        <p className="text-sm text-[var(--color-text-muted)]" role="status">
          Chargement des classes...
        </p>
      ) : classrooms.length === 0 ? (
        <EmptyState
          title="Aucune classe trouvée"
          description="Modifiez vos filtres ou ajoutez une nouvelle classe pour cette année scolaire."
          action={
            canManage ? <Button onClick={openCreateModal}>Ajouter une classe</Button> : undefined
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {classrooms.map((classroom) => (
              <Card key={classroom.id} className="overflow-hidden flex flex-col">
                <div
                  className="h-40 pl-10 pr-5 flex items-center justify-center bg-[linear-gradient(to_right,rgb(0_0_0/0.28)_0_20px,transparent_20px)]"
                  style={{ backgroundColor: getNotebookColor(classroom.level) }}
                >
                  <div className="w-full max-w-60 min-w-0 bg-white rounded px-4 pt-1 pb-3 text-center">
                    <h2 className="font-cursive text-2xl leading-[2.1] text-[var(--color-brand-navy)] truncate border-b border-[var(--color-ruling)]">
                      {classroom.name}
                    </h2>
                    <p className="mt-2 text-sm text-[var(--color-text-muted)] truncate">
                      {classroom.level_name} · {classroom.academic_year_label}
                    </p>
                  </div>
                </div>
                <CardContent className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <dl className="flex justify-around gap-2 text-sm text-center">
                    <div>
                      <dt className="text-xs text-[var(--color-text-muted)]">Élèves inscrits</dt>
                      <dd className="font-semibold text-[var(--color-text)]">
                        {classroom.students_count}
                      </dd>
                    </div>
                    {classroom.capacity != null && (
                      <div>
                        <dt className="text-xs text-[var(--color-text-muted)]">Capacité</dt>
                        <dd className="font-semibold text-[var(--color-text)]">
                          {classroom.capacity}
                        </dd>
                      </div>
                    )}
                    {classroom.subjects_count != null && (
                      <div>
                        <dt className="text-xs text-[var(--color-text-muted)]">Matières</dt>
                        <dd className="font-semibold text-[var(--color-text)]">
                          {classroom.subjects_count}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]">
                    <Link
                      to={`/classrooms/${classroom.id}`}
                      className="text-sm font-medium text-[var(--color-primary)] hover:underline"
                    >
                      Voir le détail
                    </Link>
                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditModal(classroom)}
                          aria-label={`Modifier ${classroom.name}`}
                        >
                          Modifier
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[var(--color-danger)]! hover:bg-[var(--color-danger-light)]!"
                          onClick={() => {
                            setDeleteError(null)
                            setDeleteTarget(classroom)
                          }}
                          aria-label={`Supprimer ${classroom.name}`}
                        >
                          Supprimer
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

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
        </>
      )}

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Modifier la classe ${editing.name}` : 'Ajouter une classe'}
      >
        <form id="classroom-form" onSubmit={handleFormSubmit} className="space-y-4">
          {formError && <Alert variant="danger">{formError}</Alert>}

          <Input
            label="Nom de la classe"
            placeholder="Ex. CM2 A"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
            required
          />

          <div>
            <label
              htmlFor="classroom-level"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Niveau
            </label>
            <select
              id="classroom-level"
              value={levelId}
              onChange={(e) => setLevelId(e.target.value)}
              required
              className="w-full py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg"
            >
              <option value="">Sélectionner un niveau</option>
              {levels.map((level) => (
                <option key={level.id} value={level.id}>
                  {level.name}
                </option>
              ))}
            </select>
            {fieldErrors.level && (
              <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.level}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="classroom-year"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Année scolaire
            </label>
            <select
              id="classroom-year"
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
              disabled={Boolean(editing)}
              required
              className="w-full py-2.5 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg disabled:bg-gray-100 disabled:text-gray-500"
            >
              <option value="">Sélectionner une année</option>
              {years.map((year) => (
                <option key={year.id} value={year.id} disabled={year.is_archived && !editing}>
                  {year.label}
                  {year.is_active ? ' (Active)' : ''}
                  {year.is_archived ? ' (Archivée)' : ''}
                </option>
              ))}
            </select>
            {editing && (
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                L’année scolaire ne peut pas être modifiée après la création.
              </p>
            )}
            {fieldErrors.academic_year && (
              <p className="mt-1 text-xs text-[var(--color-danger)]">
                {fieldErrors.academic_year}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Annuler
            </Button>
            <Button
              type="submit"
              isLoading={createClassroom.isPending || updateClassroom.isPending}
            >
              Enregistrer
            </Button>
          </div>
        </form>
      </Modal>

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des classes (Excel)"
        description="Téléchargez le modèle Excel adapté aux niveaux et années de l'école pour créer vos classes en masse."
        template={buildClassroomsExcelTemplate(levels, years, activeYear)}
        parseRow={(values, rowNumber) =>
          parseClassroomImportRow(values, rowNumber, levels, years, activeYear)
        }
        importRows={(rows) => runBatchImport(rows, (payload) => createClassroom.mutateAsync(payload))}
        onCompleted={(count) =>
          setFeedback(`${count} classe${count > 1 ? 's importées' : ' importée'} avec succès.`)
        }
      />

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Supprimer la classe"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              isLoading={deleteClassroom.isPending}
              onClick={() => void handleConfirmDelete()}
            >
              Confirmer la suppression
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {deleteError && <Alert variant="danger">{deleteError}</Alert>}
          <p className="text-sm text-[var(--color-text)]">
            Voulez-vous vraiment supprimer la classe{' '}
            <strong>{deleteTarget?.name}</strong> ({deleteTarget?.academic_year_label}) ? Cette
            action est irréversible.
          </p>
        </div>
      </Modal>
    </div>
  )
}
