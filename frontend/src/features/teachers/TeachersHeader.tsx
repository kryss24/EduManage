import type { Dispatch, SetStateAction } from 'react'
import type { TeacherDto } from '../../api/types/teachersSubjects'
import { Button, ActionIcon } from '../../components/ui'

interface TeachersHeaderProps {
  canWrite: boolean
  setImportOpen: Dispatch<SetStateAction<boolean>>
  setEditingTeacher: Dispatch<SetStateAction<TeacherDto | null>>
  setFormOpen: Dispatch<SetStateAction<boolean>>
}

export function TeachersHeader({
  canWrite,
  setImportOpen,
  setEditingTeacher,
  setFormOpen,
}: TeachersHeaderProps) {
  return (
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
            <ActionIcon name="import" />
            Importer (Excel)
          </Button>
          <Button
            type="button"
            onClick={() => {
              setEditingTeacher(null)
              setFormOpen(true)
            }}
          >
            <ActionIcon name="add" />
            Ajouter un enseignant
          </Button>
        </div>
      )}
    </div>
  )
}
