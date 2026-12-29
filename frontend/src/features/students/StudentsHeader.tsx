import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { StudentListItemDto } from '../../api/types/students'
import { Button, ActionIcon } from '../../components/ui'

interface StudentsHeaderProps {
  canWrite: boolean
  setImportOpen: Dispatch<SetStateAction<boolean>>
  setEditingStudent: Dispatch<SetStateAction<StudentListItemDto | null>>
  setFormOpen: Dispatch<SetStateAction<boolean>>
}

export function StudentsHeader({
  canWrite,
  setImportOpen,
  setEditingStudent,
  setFormOpen,
}: StudentsHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des élèves</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Répertoire des élèves, inscriptions par classe et coordonnées des tuteurs.
        </p>
      </div>
      {canWrite && (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/students/cards"
            className="inline-flex min-h-10 items-center rounded-lg border border-[var(--color-border)] bg-white px-4 text-sm font-medium hover:bg-[var(--color-surface-muted)]"
          >
            Cartes d’élève
          </Link>
          <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
            <ActionIcon name="import" />
            Importer (Excel)
          </Button>
          <Button
            type="button"
            onClick={() => {
              setEditingStudent(null)
              setFormOpen(true)
            }}
          >
            <ActionIcon name="add" />
            Ajouter un élève
          </Button>
        </div>
      )}
    </div>
  )
}
