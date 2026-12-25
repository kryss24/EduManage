import type { Dispatch, SetStateAction } from 'react'
import { Button, ActionIcon } from '../../components/ui'
import type { ClassroomForm } from './useClassroomForm'

interface ClassroomsHeaderProps {
  canManage: boolean
  setImportOpen: Dispatch<SetStateAction<boolean>>
  form: ClassroomForm
}

export function ClassroomsHeader({ canManage, setImportOpen, form }: ClassroomsHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text)]">Gestion des classes</h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          Consultez, filtrez et administrez les classes de l’établissement.
        </p>
      </div>
      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => setImportOpen(true)}>
            <ActionIcon name="import" />
            Importer (Excel)
          </Button>
          <Button onClick={form.openCreateModal}>
            <ActionIcon name="add" />
            Ajouter une classe
          </Button>
        </div>
      )}
    </div>
  )
}
