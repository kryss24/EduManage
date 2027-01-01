import { useId } from 'react'

interface Props {
  label: string
  hint?: string
  value: string
  error?: string
  onChange: (text: string) => void
}

export function ReasonField({ label, hint, value, error, onChange }: Props) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={200}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
      />
      <p
        id={`${id}-hint`}
        role={error ? 'alert' : undefined}
        className={`text-sm ${error ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-muted)]'}`}
      >
        {error ?? hint}
      </p>
    </div>
  )
}
