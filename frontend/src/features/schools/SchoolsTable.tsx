import type { Dispatch, SetStateAction } from 'react'
import type { SchoolDto } from '../../api/types/schoolsUsers'
import { Badge, Button } from '../../components/ui'
import type { AuthSchool } from '../../types/auth'
import { PLAN_LABELS } from '../../utils/formatters'
import type { SchoolForm } from './useSchoolForm'

interface SchoolsTableProps {
  schools: SchoolDto[]
  selectedSchool: AuthSchool | null
  setSelectedSchool: (school: AuthSchool | null) => void
  form: SchoolForm
  setToggleError: Dispatch<SetStateAction<string | null>>
  setConfirmToggleTarget: Dispatch<SetStateAction<SchoolDto | null>>
}

export function SchoolsTable({
  schools,
  selectedSchool,
  setSelectedSchool,
  form,
  setToggleError,
  setConfirmToggleTarget,
}: SchoolsTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des écoles">
      <table className="w-full text-sm text-left">
        <thead className="bg-[var(--color-surface-muted)] text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              École
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Ville
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Offre
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Devise / Fuseau
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Statut
            </th>
            <th scope="col" className="px-4 py-3 font-semibold text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)]">
          {schools.map((item) => (
            <tr key={item.id} className="hover:bg-[var(--color-bg)]">
              <th scope="row" className="px-4 py-3 font-medium text-[var(--color-text)]">
                {item.name}
              </th>
              <td className="px-4 py-3 text-[var(--color-text-muted)]">{item.city}</td>
              <td className="px-4 py-3">
                <Badge variant="info">{PLAN_LABELS[item.plan]}</Badge>
              </td>
              <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
                {item.currency} · {item.timezone}
              </td>
              <td className="px-4 py-3">
                <Badge variant={item.is_active ? 'success' : 'neutral'}>
                  {item.is_active ? 'Active' : 'Désactivée'}
                </Badge>
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-2">
                  {item.is_active && (
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedSchool?.id === item.id ? 'primary' : 'ghost'}
                      onClick={() =>
                        setSelectedSchool({
                          id: item.id,
                          name: item.name,
                          currency: item.currency,
                          timezone: item.timezone,
                        })
                      }
                    >
                      {selectedSchool?.id === item.id ? 'Sélectionnée' : 'Sélectionner'}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label={`Modifier ${item.name}`}
                    onClick={() => form.openEditModal(item)}
                  >
                    Modifier
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={item.is_active ? 'danger' : 'primary'}
                    onClick={() => {
                      setToggleError(null)
                      setConfirmToggleTarget(item)
                    }}
                  >
                    {item.is_active ? 'Désactiver' : 'Activer'}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
