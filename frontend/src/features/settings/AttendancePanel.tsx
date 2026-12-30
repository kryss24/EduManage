import { useId, type ReactNode } from 'react'
import type { RollCallMode } from '../../api/types/schoolSettings'
import { FIELD_CLASS } from './SettingFields'
import type { RulesPanelProps } from './SchoolRulesPanels'

const MODES: { value: RollCallMode; label: string; detail: string; note?: string }[] = [
  {
    value: 'LESSON',
    label: 'À chaque cours',
    detail: 'L’enseignant fait l’appel au début de chaque cours.',
  },
  {
    value: 'HALF_DAY',
    label: 'Matin et après-midi',
    detail:
      'Un appel le matin et un l’après-midi. Une absence compte pour tous les cours de la demi-journée.',
    note: 'Proposé pour le primaire',
  },
]

/** Quand se fait l'appel, et à partir de quand un élève est en retard. */
export function AttendancePanel({ draft, errors, onChange }: RulesPanelProps) {
  const id = useId()
  return (
    <div className="max-w-3xl space-y-8">
      <fieldset>
        <legend className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]">
          Quand faire l’appel
        </legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {MODES.map(({ value, label, detail, note }) => (
            <label
              key={value}
              className={`flex cursor-pointer gap-3 rounded-xl border-2 p-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--color-primary)] ${
                draft.roll_call_mode === value
                  ? 'border-[var(--color-primary)]'
                  : 'border-[var(--color-border)]'
              }`}
            >
              <input
                type="radio"
                name={`${id}-mode`}
                aria-describedby={`${id}-${value}`}
                aria-label={label}
                checked={draft.roll_call_mode === value}
                onChange={() => onChange({ roll_call_mode: value })}
                className="mt-1 size-4 shrink-0 accent-[var(--color-primary)]"
              />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span id={`${id}-${value}`} className="block text-sm text-[var(--color-text-muted)]">
                  {detail}
                </span>
                {note && (
                  <span className="mt-2 inline-block rounded-full bg-[var(--color-primary-light)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-primary)]">
                    {note}
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
        {draft.roll_call_mode === 'HALF_DAY' && (
          <Line
            id={`${id}-noon`}
            label="L’après-midi commence à"
            error={errors.afternoon_starts_at}
          >
            <input
              id={`${id}-noon`}
              type="time"
              value={draft.afternoon_starts_at}
              onChange={(event) => onChange({ afternoon_starts_at: event.target.value })}
              aria-invalid={errors.afternoon_starts_at ? true : undefined}
              className={`${FIELD_CLASS} max-w-32`}
            />
          </Line>
        )}
      </fieldset>
      <section aria-labelledby={`${id}-late-title`}>
        <h2
          id={`${id}-late-title`}
          className="font-cursive text-xl leading-loose text-[var(--color-brand-navy)]"
        >
          Retards
        </h2>
        <Line
          id={`${id}-late`}
          label="Un élève est en retard à partir de"
          hint="Avant ce délai, l’élève compte comme présent."
          error={errors.late_after_minutes}
        >
          <input
            id={`${id}-late`}
            inputMode="numeric"
            value={draft.late_after_minutes}
            onChange={(event) => onChange({ late_after_minutes: event.target.value })}
            aria-invalid={errors.late_after_minutes ? true : undefined}
            aria-describedby={`${id}-late-hint`}
            className={`${FIELD_CLASS} max-w-20`}
          />
          <span className="text-sm">minutes</span>
        </Line>
      </section>
    </div>
  )
}

interface LineProps {
  id: string
  label: string
  hint?: string
  error?: string
  children: ReactNode
}

function Line({ id, label, hint, error, children }: LineProps) {
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="flex items-center gap-2">{children}</span>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-[var(--color-text-muted)]">
          {hint}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}
    </div>
  )
}
