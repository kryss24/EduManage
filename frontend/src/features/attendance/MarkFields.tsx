import type { MarkStatus } from '../../api/types/attendance'

const NAMES: Record<MarkStatus, string> = {
  PRESENT: 'Présent',
  ABSENT: 'Absent',
  LATE: 'Retard',
}

/** Choix en cours pour un élève ; les minutes restent du texte pendant la saisie. */
export interface MarkDraft {
  status: MarkStatus
  minutes: string
}

interface MarkButtonsProps {
  pupil: string
  choices: MarkStatus[]
  status: MarkStatus
  onChoose: (status: MarkStatus) => void
}

export function MarkButtons({ pupil, choices, status, onChoose }: MarkButtonsProps) {
  return (
    <div role="group" aria-label={pupil} className="flex shrink-0 gap-1.5">
      {choices.map((choice) => (
        <button
          key={choice}
          type="button"
          aria-pressed={choice === status}
          onClick={() => onChoose(choice)}
          className={`h-10 min-w-[74px] cursor-pointer rounded-lg border px-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
            choice === status
              ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
              : 'border-[var(--color-border)] bg-white text-[var(--color-text)] hover:bg-[var(--color-bg)]'
          }`}
        >
          {NAMES[choice]}
        </button>
      ))}
    </div>
  )
}

interface MinutesFieldProps {
  pupil: string
  value: string
  onChange: (value: string) => void
  /** Délai choisi par la direction */
  lateAfter: number
}

export function MinutesField({ pupil, value, onChange, lateAfter }: MinutesFieldProps) {
  const isTooEarly = Number(value) > 0 && Number(value) < lateAfter
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-2 text-sm">
      <label className="flex items-center gap-2">
        <input
          inputMode="numeric"
          aria-label={`Minutes de retard, ${pupil}`}
          value={value}
          onChange={(event) => onChange(event.target.value.trim())}
          className="h-10 w-16 rounded-lg border border-[var(--color-border)] bg-white px-2 text-center"
        />
        min
      </label>
      {isTooEarly && (
        <span className="text-[var(--color-text-muted)]">
          Moins de {lateAfter} min : compté présent.
        </span>
      )}
    </div>
  )
}
