import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { ClassroomDto } from '../../api/generated/schema'
import type { LanguageSection, TeacherDto } from '../../api/types/teachersSubjects'
import { Alert, Button, Input, Modal } from '../../components/ui'
import { useTeacherMutations } from './hooks'

export interface TeacherFormModalProps {
  isOpen: boolean
  onClose: () => void
  teacher: TeacherDto | null
  classrooms: ClassroomDto[]
  onSaved?: (message: string) => void
}

function TeacherFormBody({
  teacher,
  classrooms,
  onClose,
  onSaved,
}: Omit<TeacherFormModalProps, 'isOpen'>) {
  const { createTeacher, updateTeacher } = useTeacherMutations()

  const [firstName, setFirstName] = useState(teacher?.first_name ?? '')
  const [lastName, setLastName] = useState(teacher?.last_name ?? '')
  const [email, setEmail] = useState(teacher?.email ?? '')
  const [phone, setPhone] = useState(teacher?.phone ?? '')
  const [section, setSection] = useState<LanguageSection>(teacher?.language_section ?? 'FR')
  const [monthlySalary, setMonthlySalary] = useState(
    teacher?.monthly_salary !== undefined && teacher?.monthly_salary !== null
      ? String(teacher.monthly_salary)
      : '',
  )
  const [classroomIds, setClassroomIds] = useState<string[]>(() =>
    teacher ? teacher.assignments.map((a) => a.classroom) : [],
  )
  const [isActive, setIsActive] = useState(teacher?.is_active ?? true)
  const [closeAccount, setCloseAccount] = useState(true)
  const canCloseAccount = Boolean(teacher?.is_active && teacher.account_is_active && !isActive)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const toggleClassroom = (id: string) => {
    setClassroomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setFieldErrors({})

    const trimmedSalary = monthlySalary.trim()
    const parsedSalary = trimmedSalary === '' ? null : Number(trimmedSalary)

    try {
      const payload = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        language_section: section,
        monthly_salary: parsedSalary,
        classroom_ids: classroomIds,
        is_active: isActive,
      }
      if (teacher) {
        const updated = await updateTeacher.mutateAsync({
          id: teacher.id,
          payload: canCloseAccount ? { ...payload, deactivate_account: closeAccount } : payload,
        })
        onSaved?.(`La fiche de ${updated.first_name} ${updated.last_name} a été mise à jour.`)
      } else {
        const created = await createTeacher.mutateAsync(payload)
        onSaved?.(`L'enseignant ${created.first_name} ${created.last_name} a été ajouté.`)
      }
      onClose()
    } catch (err) {
      setFieldErrors(extractFieldErrors(err))
      setError(getHumanErrorMessage(err))
    }
  }

  const saving = createTeacher.isPending || updateTeacher.isPending

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert variant="danger">{error}</Alert>}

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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Adresse e-mail"
          type="email"
          placeholder="nom@ecole.cm"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          required
        />
        <Input
          label="Téléphone"
          placeholder="+237 670000000"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={fieldErrors.phone}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="teacher-section"
            className="block text-sm font-medium text-[var(--color-text)] mb-1"
          >
            Section linguistique
          </label>
          <select
            id="teacher-section"
            value={section}
            onChange={(e) => setSection(e.target.value as LanguageSection)}
            className="w-full border border-[var(--color-border)] rounded-lg px-3 py-2 text-sm bg-[var(--color-surface)] text-[var(--color-text)]"
          >
            <option value="FR">Français</option>
            <option value="EN">Anglais</option>
          </select>
          {fieldErrors.language_section && (
            <p className="text-xs text-[var(--color-danger)] mt-1">
              {fieldErrors.language_section}
            </p>
          )}
        </div>

        <Input
          label="Salaire mensuel (FCFA, optionnel)"
          type="number"
          min={0}
          step={1}
          placeholder="Ex. 150000"
          value={monthlySalary}
          onChange={(e) => setMonthlySalary(e.target.value)}
          error={fieldErrors.monthly_salary}
        />
      </div>

      <div>
        <span className="block text-sm font-medium text-[var(--color-text)] mb-2">
          Classes affectées (année active)
        </span>
        {classrooms.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)]">
            Aucune classe disponible pour l’année active.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]">
            {classrooms.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={classroomIds.includes(c.id)}
                  onChange={() => toggleClassroom(c.id)}
                  className="rounded border-[var(--color-border)]"
                />
                <span>{c.name}</span>
              </label>
            ))}
          </div>
        )}
        {fieldErrors.classroom_ids && (
          <p className="text-xs text-[var(--color-danger)] mt-1">{fieldErrors.classroom_ids}</p>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="rounded border-[var(--color-border)]"
        />
        Enseignant actif
      </label>

      {canCloseAccount && (
        <label className="flex items-start gap-2 text-sm text-[var(--color-text)]">
          <input
            type="checkbox"
            checked={closeAccount}
            onChange={(e) => setCloseAccount(e.target.checked)}
            className="mt-1 rounded border-[var(--color-border)]"
          />
          <span>
            Couper aussi son accès d’enseignant à cette école
            <span className="block text-xs text-[var(--color-text-muted)]">
              Ses autres rôles et ses autres écoles ne changent pas.
            </span>
          </span>
        </label>
      )}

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

export function TeacherFormModal({
  isOpen,
  onClose,
  teacher,
  classrooms,
  onSaved,
}: TeacherFormModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={
        teacher
          ? `Modifier ${teacher.first_name} ${teacher.last_name}`
          : 'Ajouter un enseignant'
      }
    >
      {isOpen && (
        <TeacherFormBody
          key={teacher?.id ?? 'new-teacher'}
          teacher={teacher}
          classrooms={classrooms}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Modal>
  )
}
