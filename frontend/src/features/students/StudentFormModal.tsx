import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto } from '../../api/generated/schema'
import type {
  GuardianInput,
  GuardianRelationship,
  StudentGender,
  StudentListItemDto,
} from '../../api/types/students'
import { Alert, Button, Input, Modal } from '../../components/ui'
import { useStudentMutations } from './hooks'

export interface StudentFormModalProps {
  isOpen: boolean
  onClose: () => void
  student: StudentListItemDto | null
  classrooms: ClassroomDto[]
  defaultClassroomId?: string
  onSaved?: (message: string) => void
}

const EMPTY_GUARDIAN: GuardianInput = {
  first_name: '',
  last_name: '',
  phone: '',
  email: '',
  relationship: 'FATHER',
}

function StudentFormBody({
  student,
  classrooms,
  defaultClassroomId,
  onClose,
  onSaved,
}: Omit<StudentFormModalProps, 'isOpen'>) {
  const { createStudent, updateStudent } = useStudentMutations()

  const [firstName, setFirstName] = useState(student?.first_name ?? '')
  const [lastName, setLastName] = useState(student?.last_name ?? '')
  const [birthDate, setBirthDate] = useState(student?.birth_date ?? '')
  const [gender, setGender] = useState<StudentGender>(student?.gender ?? 'M')
  const [classroomId, setClassroomId] = useState(
    student?.current_enrollment?.classroom || defaultClassroomId || classrooms[0]?.id || '',
  )
  const [isActive, setIsActive] = useState(student?.is_active ?? true)
  const [guardians, setGuardians] = useState<GuardianInput[]>(() =>
    student && student.guardians.length > 0
      ? student.guardians.map((g) => ({
          first_name: g.first_name,
          last_name: g.last_name,
          phone: g.phone,
          email: g.email ?? '',
          relationship: g.relationship || 'TUTOR',
        }))
      : [{ ...EMPTY_GUARDIAN }],
  )
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const updateGuardianAt = (index: number, patch: Partial<GuardianInput>) => {
    setGuardians((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    )
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setFieldErrors({})

    const normalizedGuardians = guardians.map((g) => ({
      first_name: (g.first_name ?? '').trim(),
      last_name: g.last_name.trim(),
      phone: g.phone.trim(),
      email: (g.email ?? '').trim() || undefined,
      relationship: (g.relationship ?? 'TUTOR') as GuardianRelationship,
    }))

    try {
      if (student) {
        const updated = await updateStudent.mutateAsync({
          id: student.id,
          payload: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            birth_date: birthDate,
            gender,
            classroom: classroomId,
            guardians: normalizedGuardians,
            ...(student.is_active !== undefined ? { is_active: isActive } : {}),
          },
        })
        onSaved?.(`La fiche de ${updated.first_name} ${updated.last_name} a été mise à jour.`)
      } else {
        const created = await createStudent.mutateAsync({
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          birth_date: birthDate,
          gender,
          classroom: classroomId,
          guardians: normalizedGuardians,
        })
        onSaved?.(
          `L'élève ${created.first_name} ${created.last_name} (${created.matricule}) a été inscrit.`,
        )
      }
      onClose()
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setError(getHumanErrorMessage(err))
    }
  }

  const saving = createStudent.isPending || updateStudent.isPending

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert variant="danger">{error}</Alert>}

      {student ? (
        <div className="text-xs text-[var(--color-text-muted)] bg-[var(--color-surface-muted)] px-3 py-2 rounded-lg">
          Matricule (généré par le serveur, lecture seule) :{' '}
          <strong className="text-[var(--color-text)]">{student.matricule}</strong>
        </div>
      ) : (
        <p className="text-xs text-[var(--color-text-muted)]">
          Le matricule est attribué automatiquement lors de l’inscription.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Prénom"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          error={fieldErrors.first_name}
          required
        />
        <Input
          label="Nom"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          error={fieldErrors.last_name}
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Input
          label="Date de naissance"
          type="date"
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
          error={fieldErrors.birth_date}
          required
        />

        <div>
          <label
            htmlFor="student-gender"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Sexe
          </label>
          <select
            id="student-gender"
            value={gender}
            onChange={(e) => setGender(e.target.value as StudentGender)}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="M">Masculin</option>
            <option value="F">Féminin</option>
          </select>
          {fieldErrors.gender && (
            <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.gender}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="student-classroom"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Classe
          </label>
          <select
            id="student-classroom"
            value={classroomId}
            onChange={(e) => setClassroomId(e.target.value)}
            required
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="">Sélectionner une classe...</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.academic_year_label})
              </option>
            ))}
          </select>
          {fieldErrors.classroom && (
            <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.classroom}</p>
          )}
        </div>
      </div>

      {student?.is_active !== undefined && (
        <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="rounded border-[var(--color-border)]"
          />
          Élève actif
        </label>
      )}

      <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            Tuteurs / Parents
          </h3>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              setGuardians((prev) => [...prev, { ...EMPTY_GUARDIAN, relationship: 'MOTHER' }])
            }
          >
            + Ajouter un tuteur
          </Button>
        </div>
        {fieldErrors.guardians && (
          <p className="text-xs text-[var(--color-danger)]">{fieldErrors.guardians}</p>
        )}

        {guardians.map((g, index) => (
          <div
            key={index}
            className="p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--color-text-muted)]">
                Tuteur {index + 1}
              </span>
              {guardians.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setGuardians((prev) => prev.filter((_, idx) => idx !== index))
                  }
                  className="text-xs text-[var(--color-danger)] hover:underline"
                >
                  Retirer
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Prénom du tuteur"
                value={g.first_name ?? ''}
                onChange={(e) => updateGuardianAt(index, { first_name: e.target.value })}
              />
              <Input
                label="Nom du tuteur"
                value={g.last_name}
                onChange={(e) => updateGuardianAt(index, { last_name: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Téléphone du tuteur"
                placeholder="+237 670000000"
                value={g.phone}
                onChange={(e) => updateGuardianAt(index, { phone: e.target.value })}
                required
              />
              <Input
                label="E-mail (optionnel)"
                type="email"
                value={g.email ?? ''}
                onChange={(e) => updateGuardianAt(index, { email: e.target.value })}
              />
              <div>
                <label
                  htmlFor={`guardian-rel-${index}`}
                  className="block text-sm font-medium text-[var(--color-text)] mb-1"
                >
                  Lien de parenté
                </label>
                <select
                  id={`guardian-rel-${index}`}
                  value={g.relationship ?? 'TUTOR'}
                  onChange={(e) =>
                    updateGuardianAt(index, {
                      relationship: e.target.value as GuardianRelationship,
                    })
                  }
                  className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  <option value="FATHER">Père</option>
                  <option value="MOTHER">Mère</option>
                  <option value="TUTOR">Tuteur</option>
                  <option value="OTHER">Autre</option>
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" isLoading={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  )
}

export function StudentFormModal({
  isOpen,
  onClose,
  student,
  classrooms,
  defaultClassroomId,
  onSaved,
}: StudentFormModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={
        student ? `Modifier ${student.first_name} ${student.last_name}` : 'Ajouter un élève'
      }
    >
      {isOpen && (
        <StudentFormBody
          key={student?.id ?? 'new-student'}
          student={student}
          classrooms={classrooms}
          defaultClassroomId={defaultClassroomId}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Modal>
  )
}
