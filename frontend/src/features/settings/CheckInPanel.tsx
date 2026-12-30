import { useId } from 'react'
import type { RollCallMode } from '../../api/types/schoolSettings'
import { RoomCodesTable } from '../checkins/RoomCodesTable'
import type { RulesPanelProps } from './SchoolRulesPanels'
import { FIELD_CLASS } from './SettingFields'

const TITLE = 'font-cursive text-xl leading-loose text-[var(--color-brand-navy)]'

const MODES: { value: RollCallMode; label: string; note?: string }[] = [
  {
    value: 'HALF_DAY',
    label: 'Matin et après-midi : une fois à l’arrivée de chaque demi-journée.',
    note: 'Proposé pour le primaire',
  },
  { value: 'LESSON', label: 'À chaque cours : au début de chaque cours.' },
]

const DELAYS = [
  ['check_in_opens_before', 'Pointage possible', 'minutes avant le début'],
  ['check_in_late_after', 'En retard à partir de', 'minutes après le début'],
] as const

/** Pointage des enseignants : quand, avec quels délais, et les QR à afficher. */
export function CheckInPanel({ draft, errors, onChange }: RulesPanelProps) {
  const id = useId()
  return (
    <div className="max-w-3xl space-y-8">
      <section aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`} className={TITLE}>
          Pointage des enseignants
        </h2>
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={draft.check_in_enabled}
            onChange={(event) => onChange({ check_in_enabled: event.target.checked })}
            className="size-5 shrink-0 accent-[var(--color-primary)]"
          />
          Les enseignants pointent en scannant le QR de leur salle
        </label>
      </section>
      <fieldset>
        <legend className={TITLE}>Quand pointer</legend>
        <div className="mt-2 space-y-3">
          {MODES.map(({ value, label, note }) => (
            <label
              key={value}
              className={`flex cursor-pointer gap-3 rounded-xl border-2 p-4 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--color-primary)] ${
                draft.check_in_mode === value
                  ? 'border-[var(--color-primary)]'
                  : 'border-[var(--color-border)]'
              }`}
            >
              <input
                type="radio"
                name={`${id}-mode`}
                checked={draft.check_in_mode === value}
                onChange={() => onChange({ check_in_mode: value })}
                className="mt-0.5 size-4 shrink-0 accent-[var(--color-primary)]"
              />
              <span>
                {label}
                {note && (
                  <span className="mt-1 block text-xs font-medium text-[var(--color-primary)]">
                    {note}
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <section aria-labelledby={`${id}-delays`}>
        <h2 id={`${id}-delays`} className={TITLE}>
          Délais
        </h2>
        {DELAYS.map(([key, before, after]) => (
          <div key={key} className="mt-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label htmlFor={`${id}-${key}`}>{before}</label>
              <input
                id={`${id}-${key}`}
                inputMode="numeric"
                value={draft[key]}
                onChange={(event) => onChange({ [key]: event.target.value })}
                aria-invalid={errors[key] ? true : undefined}
                aria-describedby={`${id}-${key}-unit`}
                className={`${FIELD_CLASS} max-w-20 text-center`}
              />
              <span id={`${id}-${key}-unit`}>{after}</span>
            </div>
            {errors[key] && (
              <p role="alert" className="mt-1 text-sm text-[var(--color-danger)]">
                {errors[key]}
              </p>
            )}
          </div>
        ))}
      </section>
      <RoomCodesTable />
    </div>
  )
}
