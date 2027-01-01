import type { Dispatch, SetStateAction } from 'react'
import type { GuardianRelationship, GuardianInput } from '../../api/types/students'
import { Button, Input } from '../../components/ui'
import {
  guardianInviteHint,
  NO_PARENT_SPACE,
  wantsInvitation,
} from '../invitations/guardianInvitation'
import { InviteCheckbox } from '../invitations/InviteCheckbox'
import { useParentAccountsAllowed } from '../settings/schoolSettingsHooks'
import { EMPTY_GUARDIAN } from './emptyGuardian'

interface StudentGuardiansFieldsProps {
  setGuardians: Dispatch<SetStateAction<GuardianInput[]>>
  fieldErrors: Record<string, string>
  guardians: GuardianInput[]
  updateGuardianAt: (index: number, patch: Partial<GuardianInput>) => void
}

export function StudentGuardiansFields({
  setGuardians,
  fieldErrors,
  guardians,
  updateGuardianAt,
}: StudentGuardiansFieldsProps) {
  const canInvite = useParentAccountsAllowed()
  return (
    <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">Tuteurs / Parents</h3>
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
      {!canInvite && <p className="text-xs text-[var(--color-text-muted)]">{NO_PARENT_SPACE}</p>}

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
                onClick={() => setGuardians((prev) => prev.filter((_, idx) => idx !== index))}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            <div className="sm:col-span-2">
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
          {canInvite && !g.has_account && (
            <InviteCheckbox
              checked={wantsInvitation(g)}
              onChange={(checked) => updateGuardianAt(index, { create_account: checked })}
              disabled={!g.email?.trim()}
              hint={guardianInviteHint(g)}
            />
          )}
        </div>
      ))}
    </div>
  )
}
