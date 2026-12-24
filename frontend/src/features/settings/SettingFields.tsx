import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

export const FIELD_CLASS =
  'min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm aria-invalid:border-[var(--color-danger)]'

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="mt-8 first:mt-0">
      <h2 id={id} className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">
        {title}
      </h2>
      <div className="divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
        {children}
      </div>
    </section>
  )
}

/** Une ligne du cahier : l'intitulé et son effet à gauche, le réglage à droite. */
function SettingLine({
  label,
  htmlFor,
  hint,
  hintId,
  error,
  errorId,
  children,
}: {
  label: string
  htmlFor?: string
  hint?: string
  hintId?: string
  error?: string
  errorId?: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-x-8 gap-y-2 py-4 sm:grid-cols-[1fr_minmax(0,20rem)] sm:items-center">
      <div>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-semibold">
            {label}
          </label>
        ) : (
          <p className="text-sm font-semibold">{label}</p>
        )}
        {hint && (
          <p id={hintId} className="text-sm text-[var(--color-text-muted)]">
            {hint}
          </p>
        )}
      </div>
      <div>
        {children}
        {error && (
          <p id={errorId} className="mt-1 text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

interface FieldProps {
  label: string
  hint?: string
  error?: string
}

export function TextSetting({
  label,
  hint,
  error,
  onValue,
  suffix,
  ...props
}: FieldProps & { onValue: (value: string) => void; suffix?: string } & Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'onChange'
  >) {
  const id = useId()
  return (
    <SettingLine
      label={label}
      htmlFor={id}
      hint={hint}
      hintId={`${id}-hint`}
      error={error}
      errorId={`${id}-error`}
    >
      <span className="flex items-center gap-2">
        <input
          {...props}
          id={id}
          onChange={(event) => onValue(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            `${hint ? `${id}-hint` : ''} ${error ? `${id}-error` : ''}`.trim() || undefined
          }
          className={`${FIELD_CLASS} ${suffix ? 'max-w-24' : ''}`}
        />
        {suffix && <span className="text-sm text-[var(--color-text-muted)]">{suffix}</span>}
      </span>
    </SettingLine>
  )
}

export function TextAreaSetting({
  label,
  hint,
  error,
  value,
  maxLength,
  onValue,
}: FieldProps & { value: string; maxLength: number; onValue: (value: string) => void }) {
  const id = useId()
  return (
    <SettingLine
      label={label}
      htmlFor={id}
      hint={hint}
      hintId={`${id}-hint`}
      error={error}
      errorId={`${id}-error`}
    >
      <textarea
        id={id}
        rows={3}
        value={value}
        maxLength={maxLength}
        onChange={(event) => onValue(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint ${id}-count`}
        className={FIELD_CLASS}
      />
      <p id={`${id}-count`} className="text-right text-xs text-[var(--color-text-muted)]">
        {value.length} / {maxLength}
      </p>
    </SettingLine>
  )
}

export function SwitchSetting({
  label,
  hint,
  checked,
  onValue,
}: FieldProps & { checked: boolean; onValue: (checked: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-6 py-4">
      <div>
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-[var(--color-text-muted)]">
            {hint}
          </p>
        )}
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onValue(event.target.checked)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-500 transition-colors after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform checked:bg-[var(--color-primary)] checked:after:translate-x-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
      />
    </div>
  )
}

/** Choix unique (`radio`) ou multiple (`checkbox`), en cases côte à côte. */
export function ChoiceSetting<T extends string | number>({
  label,
  hint,
  error,
  type,
  options,
  selected,
  onToggle,
}: FieldProps & {
  type: 'radio' | 'checkbox'
  options: { value: T; label: string }[]
  selected: T[]
  onToggle: (value: T) => void
}) {
  const id = useId()
  return (
    <fieldset
      aria-describedby={
        `${hint ? `${id}-hint` : ''} ${error ? `${id}-error` : ''}`.trim() || undefined
      }
      className="grid gap-x-8 gap-y-2 py-4 sm:grid-cols-[1fr_minmax(0,20rem)] sm:items-center"
    >
      <legend className="sr-only">{label}</legend>
      <div>
        <p aria-hidden="true" className="text-sm font-semibold">
          {label}
        </p>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-[var(--color-text-muted)]">
            {hint}
          </p>
        )}
      </div>
      <div>
        <div className="flex flex-wrap gap-x-5">
          {options.map((option) => (
            <label
              key={option.value}
              className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
            >
              <input
                type={type}
                name={id}
                checked={selected.includes(option.value)}
                onChange={() => onToggle(option.value)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              {option.label}
            </label>
          ))}
        </div>
        {error && (
          <p id={`${id}-error`} className="mt-1 text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}
      </div>
    </fieldset>
  )
}
