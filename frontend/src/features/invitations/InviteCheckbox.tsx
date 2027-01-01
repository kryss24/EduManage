import { useId } from 'react'

interface InviteCheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Ce que la personne va recevoir, ou ce qui manque pour l'inviter */
  hint: string
  disabled?: boolean
}

export function InviteCheckbox({ checked, onChange, hint, disabled = false }: InviteCheckboxProps) {
  const hintId = useId()
  return (
    <div>
      <label
        className={`flex items-center gap-2 text-sm font-medium ${
          disabled ? 'text-[var(--color-text-muted)]' : 'text-[var(--color-text)]'
        }`}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          aria-describedby={hintId}
          onChange={(e) => onChange(e.target.checked)}
          className="rounded border-[var(--color-border)]"
        />
        Envoyer une invitation
      </label>
      <p id={hintId} className="ml-6 mt-1 break-words text-xs text-[var(--color-text-muted)]">
        {hint}
      </p>
    </div>
  )
}
