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
import { wantsInvitation } from '../invitations/guardianInvitation'
import { useParentAccountsAllowed } from '../settings/schoolSettingsHooks'
import { useStudentMutations } from './hooks'
import { changedGuardians, invitedText, warningText } from './guardianChanges'
import { EMPTY_GUARDIAN } from './emptyGuardian'
import { StudentIdentityFields } from './StudentIdentityFields'
import { StudentGuardiansFields } from './StudentGuardiansFields'

export interface StudentFormModalProps {
  isOpen: boolean
  onClose: () => void
  student: StudentListItemDto | null
  classrooms: ClassroomDto[]
  defaultClassroomId?: string
  onSaved?: (message: string) => void
}

function StudentFormBody({
  student,
  classrooms,
  defaultClassroomId,
  onClose,
  onSaved,
}: Omit<StudentFormModalProps, 'isOpen'>) {
  const { createStudent, updateStudent, updateGuardian } = useStudentMutations()
  const canInvite = useParentAccountsAllowed()

  const [firstName, setFirstName] = useState(student?.first_name ?? '')
  const [lastName, setLastName] = useState(student?.last_name ?? '')
  const [birthDate, setBirthDate] = useState(student?.birth_date ?? '')
  const [gender, setGender] = useState<StudentGender>(student?.gender ?? 'M')
  const [classroomId, setClassroomId] = useState(
    // Un élève pas encore réinscrit n'a pas de classe : rien n'est choisi à sa place
    student
      ? (student.current_enrollment?.classroom ?? '')
      : defaultClassroomId || classrooms[0]?.id || '',
  )
  const [isActive, setIsActive] = useState(student?.is_active ?? true)
  const [guardians, setGuardians] = useState<GuardianInput[]>(() =>
    student && student.guardians.length > 0
      ? student.guardians.map((g) => ({
          guardian_id: g.guardian_id,
          first_name: g.first_name,
          last_name: g.last_name,
          phone: g.phone,
          email: g.email ?? '',
          relationship: g.relationship || 'TUTOR',
          has_account: g.has_account,
        }))
      : [{ ...EMPTY_GUARDIAN }],
  )
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const updateGuardianAt = (index: number, patch: Partial<GuardianInput>) => {
    setGuardians((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)))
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
      ...(canInvite && wantsInvitation(g) && { create_account: true }),
    }))
    const inviteText = invitedText(normalizedGuardians)

    try {
      if (student) {
        for (const { id, payload } of changedGuardians(student.guardians, guardians)) {
          await updateGuardian.mutateAsync({ id, payload })
        }
        const updated = await updateStudent.mutateAsync({
          id: student.id,
          payload: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            birth_date: birthDate,
            gender,
            ...(classroomId && { classroom: classroomId }),
            guardians: normalizedGuardians,
            ...(student.is_active !== undefined ? { is_active: isActive } : {}),
          },
        })
        onSaved?.(
          `La fiche de ${updated.first_name} ${updated.last_name} a été mise à jour.${inviteText}${warningText(updated)}`,
        )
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
          `L'élève ${created.first_name} ${created.last_name} (${created.matricule}) a été inscrit.${inviteText}${warningText(created)}`,
        )
      }
      onClose()
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setError(getHumanErrorMessage(err))
    }
  }

  const saving = createStudent.isPending || updateStudent.isPending || updateGuardian.isPending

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

      <StudentIdentityFields
        birthDate={birthDate}
        setBirthDate={setBirthDate}
        fieldErrors={fieldErrors}
        gender={gender}
        setGender={setGender}
        classroomId={classroomId}
        setClassroomId={setClassroomId}
        canBeUnenrolled={Boolean(student && !student.current_enrollment)}
        classrooms={classrooms}
      />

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

      <StudentGuardiansFields
        setGuardians={setGuardians}
        fieldErrors={fieldErrors}
        guardians={guardians}
        updateGuardianAt={updateGuardianAt}
      />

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
      title={student ? `Modifier ${student.first_name} ${student.last_name}` : 'Ajouter un élève'}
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
