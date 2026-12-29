import { useId, useState } from 'react'
import { FIELD } from './fieldStyle'

/** Le nombre tapé n'est appliqué qu'une fois complet : on peut vider le champ pour le réécrire. */
export function NumberField({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  const id = useId()
  const [typed, setTyped] = useState<string | null>(null)
  const apply = () => {
    const number = Number((typed ?? '').replace(',', '.'))
    if (typed?.trim() && Number.isFinite(number)) onChange(number)
    setTyped(null)
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-[var(--color-text-muted)]">
        {label}
      </label>
      <input
        id={id}
        inputMode="decimal"
        value={typed ?? String(value).replace('.', ',')}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={apply}
        onKeyDown={(event) => event.key === 'Enter' && apply()}
        className={FIELD}
      />
    </div>
  )
}

export function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 shrink-0 accent-[var(--color-primary)]"
      />
      {label}
    </label>
  )
}
