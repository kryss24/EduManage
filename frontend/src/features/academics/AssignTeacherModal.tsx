import type { UseMutationResult } from '@tanstack/react-query'
import type { Dispatch, SetStateAction, FormEvent } from 'react'
import type { ClassroomDto } from '../../api/generated/schema'
import type { TeacherDto, ClassroomTeacherItemDto } from '../../api/types/teachersSubjects'
import { Modal, Alert, Button } from '../../components/ui'

interface AssignTeacherModalProps {
  assignModalOpen: boolean
  setAssignModalOpen: Dispatch<SetStateAction<boolean>>
  classroom: ClassroomDto
  handleAssignSubmit: (event: FormEvent) => Promise<void>
  assignError: string | null
  selectedTeacherId: string
  setSelectedTeacherId: Dispatch<SetStateAction<string>>
  availableTeachers: TeacherDto[]
  assignTeacher: UseMutationResult<ClassroomTeacherItemDto, Error, string, unknown>
}

export function AssignTeacherModal({
  assignModalOpen,
  setAssignModalOpen,
  classroom,
  handleAssignSubmit,
  assignError,
  selectedTeacherId,
  setSelectedTeacherId,
  availableTeachers,
  assignTeacher,
}: AssignTeacherModalProps) {
  return (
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
          <Button type="button" variant="secondary" onClick={() => setAssignModalOpen(false)}>
            Annuler
          </Button>
          <Button type="submit" isLoading={assignTeacher.isPending}>
            Affecter
          </Button>
        </div>
      </form>
    </Modal>
  )
}
