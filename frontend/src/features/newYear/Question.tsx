import { useId, type ReactNode } from 'react'

interface Props<T extends string | boolean> {
  title: string
  options: [value: T, text: string, extra?: ReactNode][]
  value: T
  onChange: (value: T) => void
  hint?: ReactNode
  /** Détail de la réponse choisie : un tableau, des dates… */
  children?: ReactNode
}

/** Une question de l'assistant : ses réponses, puis ce qu'elles entraînent. */
export function Question<T extends string | boolean>({
  title,
  options,
  value,
  onChange,
  hint,
  children,
}: Props<T>) {
  const name = useId()
  return (
    <fieldset className="min-w-0 border-t border-[var(--color-ruling)] pt-6 first:border-t-0 first:pt-0">
      <legend className="float-left w-full text-base font-semibold">{title}</legend>
      <div className="clear-both flex flex-wrap items-center gap-x-7 gap-y-1 pt-2">
        {options.map(([option, text, extra]) => (
          <div key={String(option)} className="flex flex-wrap items-center gap-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="radio"
                name={name}
                checked={option === value}
                onChange={() => onChange(option)}
                className="h-4.5 w-4.5 shrink-0 accent-[var(--color-primary)]"
              />
              {text}
            </label>
            {extra}
          </div>
        ))}
      </div>
      {children && <div className="mt-3">{children}</div>}
      {hint && <p className="mt-2 text-sm text-[var(--color-text-muted)]">{hint}</p>}
    </fieldset>
  )
}
