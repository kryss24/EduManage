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
import {
  formatGradeNumber,
} from '../../utils/gradeCalculations'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { useStudentReportCardDownload } from '../documents/useDocumentDownloads'
import { useStudentGradesQuery } from '../grades/hooks'
import { useSubjectsQuery } from '../subjects/hooks'
import { useGuardiansQuery, useStudentMutations, useStudentQuery } from './hooks'
import { StudentFormModal } from './StudentFormModal'
import { StudentPhotoModal } from './StudentPhotoModal'
import { ChartCard } from '../../components/ui'
import { usePassThreshold } from '../settings/schoolSettingsHooks'

export function StudentDetailPage() {
  const passThreshold = usePassThreshold()
  const { id } = useParams<{ id: string }>()
  const { permissions } = useAuth()
  const canWrite = hasFeatureAccess(permissions, 'students', 'A')
  const canDownloadReportCard = hasFeatureAccess(permissions, 'report_cards', 'L')
  const reportCardDownload = useStudentReportCardDownload()

  const studentQuery = useStudentQuery(id)
  const classroomsQuery = useClassroomsQuery({ page_size: 100 })
  const [feedback, setFeedback] = useState<string | null>(null)
  const [guardianError, setGuardianError] = useState<string | null>(null)

  const [editOpen, setEditOpen] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [attachMode, setAttachMode] = useState<'new' | 'existing'>('new')
  const [gradeSubjectId, setGradeSubjectId] = useState('')
  const [gradeSequenceId, setGradeSequenceId] = useState('')
  const [selectedGuardianId, setSelectedGuardianId] = useState('')
  const [gFirstName, setGFirstName] = useState('')
  const [gLastName, setGLastName] = useState('')
  const [gPhone, setGPhone] = useState('')
  const [gEmail, setGEmail] = useState('')
  const [gRelationship, setGRelationship] = useState<GuardianRelationship>('MOTHER')

  const guardiansQuery = useGuardiansQuery({ page_size: 100 }, attachOpen && canWrite)
  const { attachGuardian, detachGuardian } = useStudentMutations()
  const { activeYear, sequences } = useAcademicContext()
  const studentClassroomId = studentQuery.data?.current_enrollment?.classroom
  const studentSubjectsQuery = useSubjectsQuery(
    studentClassroomId ? { classroom: studentClassroomId, page_size: 100 } : {},
    Boolean(studentClassroomId),
  )
  const studentGradesQuery = useStudentGradesQuery(id, {
    academic_year: activeYear?.id,
    subject: gradeSubjectId || undefined,
    sequence: gradeSequenceId || undefined,
  })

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
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Relevé de notes</CardTitle>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                Moyenne pondérée provisoire · note de passage {passThreshold}/20
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {studentGradesQuery.data &&
                studentGradesQuery.data.average !== undefined &&
                studentGradesQuery.data.average !== null && (
                  <>
                    <Badge variant="info">
                      Moy. {formatGradeNumber(studentGradesQuery.data.average)} / 20
                      {studentGradesQuery.data.average_is_provisional ? ' (provisoire)' : ''}
                    </Badge>
                    {studentGradesQuery.data.pass_status && (
                      <Badge
                        variant={
                          studentGradesQuery.data.pass_status === 'PASS' ? 'success' : 'danger'
                        }
                      >
                        {studentGradesQuery.data.pass_status === 'PASS' ? 'Réussi' : 'Échoué'}
                      </Badge>
                    )}
                  </>
                )}
              {canDownloadReportCard && sequences.length > 0 && id && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isLoading={reportCardDownload.isDownloading}
                  onClick={() => {
                    const targetSeq = gradeSequenceId || sequences[0]?.id
                    if (targetSeq) {
                      void reportCardDownload.download(id, targetSeq)
                    }
                  }}
                >
                  Télécharger le bulletin (PDF)
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {reportCardDownload.error && (
              <Alert variant="warning" onClose={reportCardDownload.clearError}>
                {reportCardDownload.error}
              </Alert>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="student-grade-subject"
                  className="block text-xs font-medium text-[var(--color-text-muted)] mb-1"
                >
                  Matière
                </label>
                <select
                  id="student-grade-subject"
                  value={gradeSubjectId}
                  onChange={(e) => setGradeSubjectId(e.target.value)}
                  className="w-full border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  <option value="">Toutes les matières</option>
                  {(studentSubjectsQuery.data?.results ?? []).map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="student-grade-sequence"
                  className="block text-xs font-medium text-[var(--color-text-muted)] mb-1"
                >
                  Séquence
                </label>
                <select
                  id="student-grade-sequence"
                  value={gradeSequenceId}
                  onChange={(e) => setGradeSequenceId(e.target.value)}
                  className="w-full border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  <option value="">Toutes les séquences</option>
                  {sequences.map((seq) => (
                    <option key={seq.id} value={seq.id}>
                      Séquence {seq.number}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {studentGradesQuery.isError ? (
              <Alert variant="danger">{getHumanErrorMessage(studentGradesQuery.error)}</Alert>
            ) : studentGradesQuery.isLoading ? (
              <p className="text-sm text-[var(--color-text-muted)]" role="status">
                Chargement des notes...
              </p>
            ) : (studentGradesQuery.data?.grades.length ?? 0) === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                Aucune note enregistrée pour ces filtres.
              </p>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    <tr>
                      <th scope="col" className="py-2 pr-3">
                        Matière
                      </th>
                      <th scope="col" className="py-2 pr-3">
                        Séquence
                      </th>
                      <th scope="col" className="py-2 pr-3 text-center">
                        Coef.
                      </th>
                      <th scope="col" className="py-2 text-right">
                        Note
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {studentGradesQuery.data?.grades.map((g) => (
                      <tr key={g.id}>
                        <th scope="row" className="py-2 pr-3 font-medium text-[var(--color-text)]">
                          {g.subject_name}
                        </th>
                        <td className="py-2 pr-3 text-[var(--color-text-muted)]">
                          Séq. {g.sequence_number}
                        </td>
                        <td className="py-2 pr-3 text-center">{g.coefficient}</td>
                        <td className="py-2 text-right font-semibold text-[var(--color-text)]">
                          {formatGradeNumber(g.value)} / 20
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <ChartCard
          title="Évolution des notes par séquence"
          subtitle="Courbe des moyennes pondérées sur l’année en cours"
          badgeLabel={
            studentGradesQuery.data?.average_is_provisional ? 'Provisoire · à valider' : undefined
          }
          type="line"
          labels={(studentGradesQuery.data?.evolution ?? []).map((pt) => pt.label)}
          datasets={[
            {
              label: gradeSubjectId ? 'Note matière (/20)' : 'Moyenne élève (/20)',
              data: (studentGradesQuery.data?.evolution ?? []).map((pt) => pt.average),
              color: '#0b4a9a',
            },
          ]}
          yMin={0}
          yMax={20}
          valueSuffix=" / 20"
          isLoading={studentGradesQuery.isLoading}
          isError={studentGradesQuery.isError}
          errorMessage={
            studentGradesQuery.error ? getHumanErrorMessage(studentGradesQuery.error) : undefined
          }
          emptyMessage="Aucune donnée de séquence disponible pour tracer l’évolution."
          ariaLabel={`Graphique d’évolution des notes de ${student.first_name} ${student.last_name}`}
        />
      </div>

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
