import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Modal,
} from '../../components/ui'
import { useStudentsQuery } from '../students/hooks'
import { useSubjectsQuery } from '../subjects/hooks'
import {
  useClassroomTeacherMutations,
  useClassroomTeachersQuery,
  useTeachersQuery,
} from '../teachers/hooks'
import { useClassroomQuery } from './hooks'

export function ClassroomDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user, permissions } = useAuth()
  const canAdminClass = hasFeatureAccess(permissions, 'classrooms', 'A')
  const canReadStudents = hasFeatureAccess(permissions, 'students', 'L')

  const classroomQuery = useClassroomQuery(id)
  const teachersSlotQuery = useClassroomTeachersQuery(id)
  const subjectsQuery = useSubjectsQuery(id ? { classroom: id, page_size: 100 } : {})
  const studentsQuery = useStudentsQuery(
    id && canReadStudents ? { classroom: id, page_size: 10 } : {},
  )
  const allTeachersQuery = useTeachersQuery(
    canAdminClass ? { is_active: true, page_size: 100 } : {},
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
        <Link to={backPath} className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux classes
        </Link>
        <Alert variant="danger">
          {classroomQuery.error ? getHumanErrorMessage(classroomQuery.error) : 'Classe introuvable.'}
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
        <Link to={backPath} className="text-sm font-medium text-[var(--color-primary)] hover:underline">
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <CardTitle>Élèves</CardTitle>
            {canReadStudents && (
              <Link
                to={`/students?classroom=${classroom.id}`}
                className="text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                Voir la liste complète
              </Link>
            )}
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!canReadStudents ? (
              <p className="text-[var(--color-text-muted)]">
                Effectif inscrit : <strong>{classroom.students_count}</strong> élève
                {classroom.students_count > 1 ? 's' : ''}.
              </p>
            ) : studentsQuery.isLoading ? (
              <p className="text-[var(--color-text-muted)]">Chargement des élèves...</p>
            ) : enrolledStudents.length === 0 ? (
              <p className="text-[var(--color-text-muted)]">
                Aucun élève inscrit dans cette classe pour le moment.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {enrolledStudents.slice(0, 6).map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between gap-2">
                    <Link
                      to={`/students/${s.id}`}
                      className="font-medium text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                    >
                      {s.last_name} {s.first_name}
                    </Link>
                    <span className="text-xs text-[var(--color-text-muted)]">{s.matricule}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CardTitle>Enseignants</CardTitle>
              {slotData && (
                <Badge variant={slotData.is_complete ? 'success' : 'warning'}>
                  {slotData.is_complete ? 'Complet (FR + EN)' : 'Incomplet'}
                </Badge>
              )}
            </div>
            {canAdminClass && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAssignError(null)
                  setAssignModalOpen(true)
                }}
              >
                Affecter un enseignant
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {teachersSlotQuery.isLoading ? (
              <p className="text-[var(--color-text-muted)]">Chargement des affectations...</p>
            ) : (
              <>
                {[
                  { label: 'Section Français (FR)', item: slotData?.fr_teacher ?? null },
                  { label: 'Section Anglais (EN)', item: slotData?.en_teacher ?? null },
                ].map(({ label, item }) => (
                  <div
                    key={label}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]"
                  >
                    <div>
                      <p className="text-xs font-medium text-[var(--color-text-muted)]">{label}</p>
                      {item ? (
                        <Link
                          to={`/teachers/${item.teacher_id}`}
                          className="font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                        >
                          {item.first_name} {item.last_name}
                        </Link>
                      ) : (
                        <p className="text-xs text-[var(--color-warning)] mt-0.5">
                          Aucun titulaire affecté
                        </p>
                      )}
                    </div>
                    {item && canAdminClass && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={unassignTeacher.isPending}
                        onClick={() => void handleUnassign(item.assignment_id)}
                      >
                        Retirer
                      </Button>
                    )}
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <CardTitle>Matières</CardTitle>
            {canAdminClass && (
              <Link
                to="/subjects"
                className="text-xs font-medium text-[var(--color-primary)] hover:underline"
              >
                Gérer les matières
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {subjectsQuery.isLoading ? (
              <p className="text-sm text-[var(--color-text-muted)]">Chargement des matières...</p>
            ) : subjects.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                Aucune matière configurée pour cette classe.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th scope="col" className="py-2 pr-3">Matière</th>
                      <th scope="col" className="py-2 pr-3">Enseignant</th>
                      <th scope="col" className="py-2 text-right">Coef.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {subjects.map((subject) => (
                      <tr key={subject.id}>
                        <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                          {subject.name}
                        </th>
                        <td className="py-2 pr-3 text-xs text-[var(--color-text-muted)]">
                          {subject.teacher_name} ({subject.teacher_section})
                        </td>
                        <td className="py-2 text-right">
                          <Badge variant="info">{subject.coefficient}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Classement</CardTitle>
            <Badge variant="neutral">Disponible en F4 / F5</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-[var(--color-text-muted)]">
              Moyennes de classe et classement par séquence (prévu en F4 / F5).
            </p>
          </CardContent>
        </Card>
      </div>

      <Modal
        isOpen={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={`Affecter un enseignant à ${classroom.name}`}
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          {assignError && <Alert variant="danger">{assignError}</Alert>}

          <div>
            <label
              htmlFor="assign-classroom-teacher"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Enseignant
            </label>
            <select
              id="assign-classroom-teacher"
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              required
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="">Choisir un enseignant...</option>
              {availableTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.first_name} {t.last_name} ({t.language_section})
                </option>
              ))}
            </select>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Une classe accueille au plus un titulaire Français (FR) et un titulaire Anglais (EN).
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAssignModalOpen(false)}
            >
              Annuler
            </Button>
            <Button type="submit" isLoading={assignTeacher.isPending}>
              Affecter
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
