import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { SubjectDto } from '../../api/types/teachersSubjects'
import { useAuth } from '../../auth'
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
  runBatchImport,
} from '../../components/ui'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { useClassroomTeachersQuery, useTeachersQuery } from '../teachers/hooks'
import { BulkSubjectsModal } from './BulkSubjectsModal'
import { buildSubjectsExcelTemplate, parseSubjectImportRow } from './excelTemplate'
import { useSubjectMutations, useSubjectsQuery } from './hooks'

const PAGE_SIZE = 20

export function SubjectsPage() {
  const { user, effectiveSchoolId } = useAuth()
  const { activeYear } = useAcademicContext()

  const [classroomFilter, setClassroomFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [feedback, setFeedback] = useState<string | null>(null)
  const [inlineError, setInlineError] = useState<string | null>(null)
  const [editingCoefs, setEditingCoefs] = useState<Record<string, string>>({})

  const [formOpen, setFormOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [editingSubject, setEditingSubject] = useState<SubjectDto | null>(null)
  const [formClassroomId, setFormClassroomId] = useState('')
  const [formTeacherId, setFormTeacherId] = useState('')
  const [formName, setFormName] = useState('')
  const [formCoeff, setFormCoeff] = useState('2')
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [deleteTarget, setDeleteTarget] = useState<SubjectDto | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const classroomsQuery = useClassroomsQuery({
    academic_year: activeYear?.id,
    page_size: 100,
  })
  const subjectsQuery = useSubjectsQuery({
    page,
    page_size: PAGE_SIZE,
    classroom: classroomFilter || undefined,
    academic_year: activeYear?.id,
    search: search.trim() || undefined,
    ordering: 'name',
  })

  const formTeachersQuery = useClassroomTeachersQuery(
    formOpen ? formClassroomId || undefined : undefined,
  )
  const schoolTeachersQuery = useTeachersQuery(
    importOpen ? { is_active: true, page_size: 100 } : {},
  )

  const { createSubject, updateSubject, deleteSubject } = useSubjectMutations()

  if (user?.role === 'SUPER_ADMIN' && !effectiveSchoolId) {
    return (
      <Alert variant="info" title="Sélection d'école requise">
        Sélectionnez une école dans la barre supérieure pour gérer les matières.
      </Alert>
    )
  }

  const classrooms = classroomsQuery.data?.results ?? []
  const schoolTeachers = schoolTeachersQuery.data?.results ?? []
  const subjects = subjectsQuery.data?.results ?? []
  const totalCount = subjectsQuery.data?.count ?? 0

  const assignedFormTeachers = [
    formTeachersQuery.data?.fr_teacher,
    formTeachersQuery.data?.en_teacher,
  ].filter((t): t is NonNullable<typeof t> => Boolean(t))

  const openCreateModal = () => {
    const defaultClass = classroomFilter || classrooms[0]?.id || ''
    setEditingSubject(null)
    setFormClassroomId(defaultClass)
    setFormTeacherId('')
    setFormName('')
    setFormCoeff('2')
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const openEditModal = (subject: SubjectDto) => {
    setEditingSubject(subject)
    setFormClassroomId(subject.classroom)
    setFormTeacherId(subject.teacher)
    setFormName(subject.name)
    setFormCoeff(String(subject.coefficient))
    setFormError(null)
    setFieldErrors({})
    setFormOpen(true)
  }

  const handleFormSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setFieldErrors({})

    const coefValue = Number(formCoeff)
    if (!Number.isInteger(coefValue) || coefValue < 1) {
      setFieldErrors({ coefficient: 'Le coefficient doit être un entier supérieur ou égal à 1.' })
      return
    }

    try {
      if (editingSubject) {
        const updated = await updateSubject.mutateAsync({
          id: editingSubject.id,
          payload: {
            name: formName.trim(),
            coefficient: coefValue,
            teacher: formTeacherId,
          },
        })
        setFeedback(`La matière « ${updated.name} » a été mise à jour.`)
      } else {
        const created = await createSubject.mutateAsync({
          classroom: formClassroomId,
          teacher: formTeacherId,
          name: formName.trim(),
          coefficient: coefValue,
        })
        setFeedback(`La matière « ${created.name} » a été ajoutée à ${created.classroom_name}.`)
      }
      setFormOpen(false)
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setFormError(getHumanErrorMessage(err))
    }
  }

  const handleSaveInlineCoefficient = async (subject: SubjectDto) => {
    const raw = editingCoefs[subject.id]
    if (raw === undefined) return
    const nextCoef = Number(raw)
    setInlineError(null)
    if (!Number.isInteger(nextCoef) || nextCoef < 1) {
      setInlineError(
        `Le coefficient de « ${subject.name} » doit être un entier supérieur ou égal à 1.`,
      )
      return
    }
    try {
      await updateSubject.mutateAsync({
        id: subject.id,
        payload: { coefficient: nextCoef },
      })
      setEditingCoefs((prev) => {
        const next = { ...prev }
        delete next[subject.id]
        return next
      })
      setFeedback(`Coefficient de « ${subject.name} » mis à jour (${nextCoef}).`)
    } catch (err) {
      setInlineError(getHumanErrorMessage(err))
    }
  }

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des matières</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Programme scolaire par classe, enseignants titulaires et coefficients.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
            Importer (Excel)
          </Button>
          <Button type="button" variant="secondary" onClick={() => setBulkOpen(true)}>
            Ajout groupé
          </Button>
          <Button type="button" onClick={openCreateModal}>
            Ajouter une matière
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback(null)}>
          {feedback}
        </Alert>
      )}
      {inlineError && (
        <Alert variant="danger" onClose={() => setInlineError(null)}>
          {inlineError}
        </Alert>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-52">
              <Input
                aria-label="Rechercher une matière"
                placeholder="Nom de la matière..."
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

            <Badge variant="neutral">
              {totalCount} résultat{totalCount > 1 ? 's' : ''}
            </Badge>
          </div>
        </CardContent>
      </Card>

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
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des matières">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--color-surface-muted)] text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Matière
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Classe
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Enseignant
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Coefficient
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {subjects.map((subject) => {
                  const draftCoef = editingCoefs[subject.id]
                  const currentCoefValue = draftCoef ?? String(subject.coefficient)
                  const isDirty = draftCoef !== undefined && draftCoef !== String(subject.coefficient)

                  return (
                    <tr key={subject.id} className="hover:bg-[var(--color-bg)]">
                      <th scope="row" className="px-4 py-3 font-semibold text-[var(--color-text)]">
                        {subject.name}
                      </th>
                      <td className="px-4 py-3">
                        <Badge variant="neutral">{subject.classroom_name}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--color-text)]">{subject.teacher_name}</span>
                          <Badge variant={subject.teacher_section === 'FR' ? 'info' : 'success'}>
                            {subject.teacher_section}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            aria-label={`Coefficient de ${subject.name} (${subject.classroom_name})`}
                            value={currentCoefValue}
                            onChange={(e) =>
                              setEditingCoefs((prev) => ({
                                ...prev,
                                [subject.id]: e.target.value,
                              }))
                            }
                            className="w-16 border border-[var(--color-border)] rounded-lg px-2 py-1 text-sm text-center bg-[var(--color-surface)]"
                          />
                          {isDirty && (
                            <Button
                              type="button"
                              size="sm"
                              isLoading={updateSubject.isPending}
                              onClick={() => void handleSaveInlineCoefficient(subject)}
                            >
                              Valider
                            </Button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            aria-label={`Modifier ${subject.name} (${subject.classroom_name})`}
                            onClick={() => openEditModal(subject)}
                          >
                            Modifier
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            aria-label={`Supprimer ${subject.name} (${subject.classroom_name})`}
                            onClick={() => {
                              setDeleteError(null)
                              setDeleteTarget(subject)
                            }}
                          >
                            Supprimer
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={totalCount}
            hasNext={Boolean(subjectsQuery.data?.next)}
            hasPrevious={Boolean(subjectsQuery.data?.previous)}
            onPageChange={setPage}
          />
        </Card>
      )}

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingSubject ? `Modifier ${editingSubject.name}` : 'Ajouter une matière'}
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError && <Alert variant="danger">{formError}</Alert>}

          <div>
            <label
              htmlFor="subject-classroom-select"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Classe
            </label>
            <select
              id="subject-classroom-select"
              value={formClassroomId}
              disabled={Boolean(editingSubject)}
              onChange={(e) => {
                setFormClassroomId(e.target.value)
                setFormTeacherId('')
              }}
              required
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)] disabled:bg-[var(--color-surface-muted)]"
            >
              <option value="">Sélectionner une classe...</option>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {fieldErrors.classroom && (
              <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.classroom}</p>
            )}
          </div>

          <Input
            label="Nom de la matière"
            placeholder="Ex. Mathématiques"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            error={fieldErrors.name}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="subject-teacher-select"
                className="block text-sm font-medium text-[var(--color-text)] mb-1"
              >
                Enseignant (affecté à la classe)
              </label>
              <select
                id="subject-teacher-select"
                value={formTeacherId}
                onChange={(e) => setFormTeacherId(e.target.value)}
                required
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="">Sélectionner un enseignant...</option>
                {assignedFormTeachers.map((t) => (
                  <option key={t.teacher_id} value={t.teacher_id}>
                    {t.first_name} {t.last_name} ({t.section})
                  </option>
                ))}
              </select>
              {fieldErrors.teacher && (
                <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.teacher}</p>
              )}
              {formClassroomId &&
                !formTeachersQuery.isLoading &&
                assignedFormTeachers.length === 0 && (
                  <p className="text-xs text-[var(--color-warning)] mt-1">
                    Affectez d’abord un enseignant FR ou EN dans le détail de cette classe.
                  </p>
                )}
            </div>

            <Input
              label="Coefficient"
              type="number"
              min={1}
              max={20}
              step={1}
              value={formCoeff}
              onChange={(e) => setFormCoeff(e.target.value)}
              error={fieldErrors.coefficient}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" isLoading={saving}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Modal>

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

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Supprimer la matière"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={deleteSubject.isPending}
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
            Voulez-vous supprimer la matière <strong>{deleteTarget?.name}</strong> (
            {deleteTarget?.classroom_name}) ? Cette action est refusée si des notes y sont déjà
            associées.
          </p>
        </div>
      </Modal>
    </div>
  )
}
