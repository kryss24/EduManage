import { useEffect, useId, useRef, type FormEvent, type ReactNode, type SelectHTMLAttributes } from 'react'

export const SELECT =
  'min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm aria-invalid:border-[var(--color-danger)]'

interface SidePanelProps {
  title: string
  subtitle: string
  onSubmit?: (event: FormEvent) => void
  children: ReactNode
}

/** Panneau à droite de la grille ; sous elle quand l'écran est étroit. */
export function SidePanel({ title, subtitle, onSubmit, children }: SidePanelProps) {
  const id = useId()
  const ref = useRef<HTMLFormElement>(null)
  // Sur un écran étroit, le panneau s'ouvre sous la grille : on l'amène à l'écran
  useEffect(() => {
    // Sans rien renvoyer : la promesse des navigateurs récents serait prise pour un nettoyage
    ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  return (
    <form
      ref={ref}
      aria-labelledby={id}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit?.(event)
      }}
      className="no-print space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 xl:sticky xl:top-4"
    >
      <div>
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm font-medium text-[var(--color-primary)]">{subtitle}</p>
      </div>
      {children}
    </form>
  )
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  error?: string | null
}

export function SelectField({ label, error, children, ...props }: SelectFieldProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={SELECT}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  )
}
