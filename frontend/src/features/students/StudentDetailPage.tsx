import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { GuardianRelationship } from '../../api/types/students'
import { hasFeatureAccess, useAuth } from '../../auth'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  PersonAvatar,
} from '../../components/ui'
import { formatDateFr, GENDER_LABELS, RELATIONSHIP_LABELS } from '../../utils/formatters'
import { useClassroomsQuery } from '../academics/hooks'
import { useGuardiansQuery, useStudentMutations, useStudentQuery } from './hooks'
import { StudentFormModal } from './StudentFormModal'
import { StudentPhotoModal } from './StudentPhotoModal'

export function StudentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { permissions } = useAuth()
  const canWrite = hasFeatureAccess(permissions, 'students', 'A')

  const studentQuery = useStudentQuery(id)
  const classroomsQuery = useClassroomsQuery({ page_size: 100 })
  const [feedback, setFeedback] = useState<string | null>(null)
  const [guardianError, setGuardianError] = useState<string | null>(null)

  const [editOpen, setEditOpen] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [attachMode, setAttachMode] = useState<'new' | 'existing'>('new')
  const [selectedGuardianId, setSelectedGuardianId] = useState('')
  const [gFirstName, setGFirstName] = useState('')
  const [gLastName, setGLastName] = useState('')
  const [gPhone, setGPhone] = useState('')
  const [gEmail, setGEmail] = useState('')
  const [gRelationship, setGRelationship] = useState<GuardianRelationship>('MOTHER')

  const guardiansQuery = useGuardiansQuery({ page_size: 100 }, attachOpen && canWrite)
  const { attachGuardian, detachGuardian } = useStudentMutations()

  if (studentQuery.isLoading) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]" role="status">
        Chargement de la fiche élève...
      </p>
    )
  }

  if (studentQuery.isError || !studentQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/students" className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux élèves
        </Link>
        <Alert variant="danger">
          {studentQuery.error ? getHumanErrorMessage(studentQuery.error) : 'Élève introuvable.'}
        </Alert>
      </div>
    )
  }

  const student = studentQuery.data
  const availableExistingGuardians = (guardiansQuery.data?.results ?? []).filter(
    (g) => !student.guardians.some((linked) => linked.guardian_id === g.id),
  )

  const handleAttachGuardian = async (event: FormEvent) => {
    event.preventDefault()
    setGuardianError(null)
    try {
      await attachGuardian.mutateAsync({
        studentId: student.id,
        payload:
          attachMode === 'existing'
            ? { guardian_id: selectedGuardianId, relationship: gRelationship }
            : {
                first_name: gFirstName.trim(),
                last_name: gLastName.trim(),
                phone: gPhone.trim(),
                email: gEmail.trim() || undefined,
                relationship: gRelationship,
              },
      })
      setFeedback('Le tuteur a été rattaché à cet élève.')
      setAttachOpen(false)
      setGFirstName('')
      setGLastName('')
      setGPhone('')
      setGEmail('')
      setSelectedGuardianId('')
    } catch (err) {
      setGuardianError(getHumanErrorMessage(err))
    }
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
      <div>
        <Link to="/students" className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          ← Retour aux élèves
        </Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <PersonAvatar
              firstName={student.first_name}
              lastName={student.last_name}
              photoUrl={student.photo_url}
              size="lg"
            />
            <div>
              <h1 className="text-2xl font-bold text-[var(--color-text)]">
                {student.first_name} {student.last_name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <Badge variant="neutral">{student.matricule}</Badge>
                <Badge variant="info">{GENDER_LABELS[student.gender]}</Badge>
                {student.is_active !== undefined && (
                  <Badge variant={student.is_active ? 'success' : 'neutral'}>
                    {student.is_active ? 'Actif' : 'Inactif'}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" onClick={() => setPhotoOpen(true)}>
                Mettre à jour la photo
              </Button>
              <Button type="button" onClick={() => setEditOpen(true)}>
                Modifier le dossier
              </Button>
            </div>
          )}
        </div>
      </div>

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
        <Card>
          <CardHeader>
            <CardTitle>Profil et scolarité</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">Date de naissance</span>
              <span className="font-medium text-[var(--color-text)]">
                {formatDateFr(student.birth_date)}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">Classe actuelle</span>
              <span className="font-medium text-[var(--color-text)]">
                {student.current_enrollment ? (
                  <Link
                    to={`/classrooms/${student.current_enrollment.classroom}`}
                    className="text-[var(--color-primary)] hover:underline"
                  >
                    {student.current_enrollment.classroom_name}
                  </Link>
                ) : (
                  'Non inscrit'
                )}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">Année scolaire</span>
              <span className="font-medium text-[var(--color-text)]">
                {student.current_enrollment?.academic_year_label ?? '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1 border-b border-[var(--color-border)]">
              <span className="text-[var(--color-text-muted)]">Enseignant Français</span>
              <span className="font-medium text-[var(--color-text)]">
                {student.classroom_teachers.fr_teacher?.full_name ?? 'Non affecté'}
              </span>
            </div>
            <div className="flex justify-between gap-2 py-1">
              <span className="text-[var(--color-text-muted)]">Enseignant Anglais</span>
              <span className="font-medium text-[var(--color-text)]">
                {student.classroom_teachers.en_teacher?.full_name ?? 'Non affecté'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between gap-2">
            <CardTitle>Parents / Tuteurs</CardTitle>
            {canWrite && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setGuardianError(null)
                  setAttachOpen(true)
                }}
              >
                Rattacher un tuteur
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            {student.guardians.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">Aucun tuteur rattaché.</p>
            ) : (
              student.guardians.map((g) => (
                <div
                  key={g.guardian_id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]"
                >
                  <div className="text-sm">
                    <div className="font-semibold text-[var(--color-text)]">
                      {g.first_name} {g.last_name}{' '}
                      <Badge variant="neutral" className="ml-1">
                        {RELATIONSHIP_LABELS[g.relationship] ?? 'Tuteur'}
                      </Badge>
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                      Tél. : {g.phone}
                      {g.email ? ` · ${g.email}` : ''}
                    </div>
                  </div>
                  {canWrite && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={detachGuardian.isPending}
                      onClick={() => void handleDetachGuardian(g.guardian_id)}
                    >
                      Détacher
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle>Notes et évolution</CardTitle>
          <Badge variant="info">Disponible en F3</Badge>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-[var(--color-text-muted)]">
            Le relevé des notes par séquence et la courbe d’évolution seront affichés ici au
            sprint F3.
          </p>
        </CardContent>
      </Card>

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

      <Modal
        isOpen={attachOpen}
        onClose={() => setAttachOpen(false)}
        title="Rattacher un tuteur"
      >
        <form onSubmit={handleAttachGuardian} className="space-y-4">
          {guardianError && <Alert variant="danger">{guardianError}</Alert>}

          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={attachMode === 'new' ? 'primary' : 'secondary'}
              onClick={() => setAttachMode('new')}
            >
              Nouveau tuteur
            </Button>
            <Button
              type="button"
              size="sm"
              variant={attachMode === 'existing' ? 'primary' : 'secondary'}
              onClick={() => setAttachMode('existing')}
            >
              Tuteur existant
            </Button>
          </div>

          {attachMode === 'existing' ? (
            <div>
              <label
                htmlFor="existing-guardian-select"
                className="block text-sm font-medium text-[var(--color-text)] mb-1"
              >
                Sélectionner un tuteur de l’école
              </label>
              <select
                id="existing-guardian-select"
                value={selectedGuardianId}
                onChange={(e) => setSelectedGuardianId(e.target.value)}
                required
                className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                <option value="">Choisir un tuteur...</option>
                {availableExistingGuardians.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.first_name} {g.last_name} ({g.phone})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Prénom"
                  value={gFirstName}
                  onChange={(e) => setGFirstName(e.target.value)}
                />
                <Input
                  label="Nom"
                  value={gLastName}
                  onChange={(e) => setGLastName(e.target.value)}
                  required
                />
              </div>
              <Input
                label="Téléphone"
                placeholder="+237 670000000"
                value={gPhone}
                onChange={(e) => setGPhone(e.target.value)}
                required
              />
              <Input
                label="E-mail (optionnel)"
                type="email"
                value={gEmail}
                onChange={(e) => setGEmail(e.target.value)}
              />
            </>
          )}

          <div>
            <label
              htmlFor="attach-relationship-select"
              className="block text-sm font-medium text-[var(--color-text)] mb-1"
            >
              Lien de parenté
            </label>
            <select
              id="attach-relationship-select"
              value={gRelationship}
              onChange={(e) => setGRelationship(e.target.value as GuardianRelationship)}
              className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
            >
              <option value="FATHER">Père</option>
              <option value="MOTHER">Mère</option>
              <option value="TUTOR">Tuteur</option>
              <option value="OTHER">Autre</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAttachOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" isLoading={attachGuardian.isPending}>
              Rattacher
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
