import { useId, useState } from 'react'

const MAX_BYTES = 4 * 1024 * 1024
const FIELD =
  'w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm aria-invalid:border-[var(--color-danger)]'

interface ReasonFieldProps {
  label?: string
  value: string
  error?: string
  onChange: (value: string) => void
}

export function ReasonField({ label = 'Motif', value, error, onChange }: ReasonFieldProps) {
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
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={FIELD}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  )
}

interface ProofFieldProps {
  file: File | null
  error?: string
  onChange: (file: File | null) => void
}

/** Photo du certificat, facultative. */
export function ProofField({ file, error, onChange }: ProofFieldProps) {
  const [refused, setRefused] = useState<string>()
  const message = refused ?? error
  const choose = (chosen?: File) => {
    if (!chosen) return
    const isImage = ['image/png', 'image/jpeg'].includes(chosen.type)
    const reason = !isImage
      ? 'Choisissez une photo PNG ou JPG.'
      : chosen.size > MAX_BYTES
        ? 'La photo dépasse 4 Mo.'
        : undefined
    setRefused(reason)
    onChange(reason ? null : chosen)
  }
  return (
    <div>
      <p className="mb-1 text-sm font-medium">Pièce jointe (facultatif)</p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex min-h-11 cursor-pointer items-center rounded-lg border border-[var(--color-border)] bg-white px-3 font-medium text-[var(--color-primary)] hover:bg-[var(--color-bg)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--color-primary)]">
          Choisir un fichier
          <input
            type="file"
            accept="image/png,image/jpeg"
            aria-label="Pièce jointe, photo PNG ou JPG"
            onChange={(event) => {
              choose(event.target.files?.[0])
              event.target.value = ''
            }}
            className="sr-only"
          />
        </label>
        <span className="min-w-0 text-[var(--color-text-muted)] wrap-anywhere">
          {file?.name ?? 'Aucun fichier'}
        </span>
        {file && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-action text-sm text-[var(--color-danger)]"
          >
            Retirer
          </button>
        )}
      </div>
      {message && (
        <p role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
          {message}
        </p>
      )}
    </div>
  )
}
