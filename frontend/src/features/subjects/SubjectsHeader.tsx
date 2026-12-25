import type { Dispatch, SetStateAction } from 'react'
import { Button, ActionIcon } from '../../components/ui'
import type { SubjectForm } from './useSubjectForm'

interface SubjectsHeaderProps {
  setImportOpen: Dispatch<SetStateAction<boolean>>
  setBulkOpen: Dispatch<SetStateAction<boolean>>
  form: SubjectForm
}

export function SubjectsHeader({ setImportOpen, setBulkOpen, form }: SubjectsHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des matières</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Programme scolaire par classe, enseignants titulaires et coefficients.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
          <ActionIcon name="import" />
          Importer (Excel)
        </Button>
        <Button type="button" variant="secondary" onClick={() => setBulkOpen(true)}>
          <ActionIcon name="bulk" />
          Ajout groupé
        </Button>
        <Button type="button" onClick={form.openCreateModal}>
          <ActionIcon name="add" />
          Ajouter une matière
        </Button>
      </div>
    </div>
  )
}
