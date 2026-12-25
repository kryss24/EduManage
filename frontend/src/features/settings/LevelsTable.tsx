import type { Dispatch, SetStateAction } from 'react'
import type { LevelDto } from '../../api/generated/schema'
import { RowAction } from './RowAction'
import type { LevelForm } from './useLevelForm'

interface LevelsTableProps {
  levels: LevelDto[]
  form: LevelForm
  setDeleteError: Dispatch<SetStateAction<string | null>>
  setDeleteTarget: Dispatch<SetStateAction<LevelDto | null>>
}

export function LevelsTable({ levels, form, setDeleteError, setDeleteTarget }: LevelsTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th className="py-2 pr-4">Ordre</th>
            <th className="py-2 pr-4">Nom</th>
            <th className="py-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {levels.map((level) => (
            <tr key={level.id}>
              <td className="py-2.5 pr-4">{level.order}</td>
              <td className="py-2.5 pr-4 font-medium text-[var(--color-text)]">{level.name}</td>
              <td className="py-2.5 text-right space-x-4">
                <RowAction
                  aria-label={`Modifier ${level.name}`}
                  onClick={() => form.openEdit(level)}
                >
                  Modifier
                </RowAction>
                <RowAction
                  danger
                  aria-label={`Supprimer ${level.name}`}
                  onClick={() => {
                    setDeleteError(null)
                    setDeleteTarget(level)
                  }}
                >
                  Supprimer
                </RowAction>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
