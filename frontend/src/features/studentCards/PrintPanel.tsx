import type { CardsPrintInput } from '../../api/types/documentTemplates'
import { CheckField } from '../templates/fields'

export type PrintOptions = Pick<CardsPrintInput, 'both_sides' | 'per_page' | 'crop_marks'>

interface PrintPanelProps {
  options: PrintOptions
  count: number
  onChange: (options: PrintOptions) => void
}

/** À droite : réglages de la planche à découper. */
export function PrintPanel({ options, count, onChange }: PrintPanelProps) {
  const sheets = Math.ceil(count / options.per_page) * (options.both_sides ? 2 : 1)
  return (
    <section
      aria-labelledby="print-title"
      className="space-y-5 self-start max-lg:order-first rounded-xl border border-[var(--color-border)] bg-white p-5 lg:sticky lg:top-0"
    >
      <h2 id="print-title" className="text-lg font-semibold">
        Impression
      </h2>
      <Choice
        label="Faces"
        value={options.both_sides}
        choices={[
          [false, 'Recto seul'],
          [true, 'Recto et verso'],
        ]}
        onChange={(both_sides) => onChange({ ...options, both_sides })}
      />
      <Choice
        label="Cartes par page A4"
        value={options.per_page}
        choices={[
          [10, '10 cartes (2 × 5)'],
          [8, '8 cartes (2 × 4)'],
        ]}
        onChange={(per_page) => onChange({ ...options, per_page })}
      />
      <CheckField
        label="Repères de coupe"
        checked={options.crop_marks}
        onChange={(crop_marks) => onChange({ ...options, crop_marks })}
      />
      <div>
        <h3 className="mb-2 text-sm font-medium">Aperçu page A4</h3>
        <div className="flex justify-center rounded-lg bg-[var(--color-bg)] p-4">
          <SheetSketch options={options} count={count} />
        </div>
        <p className="mt-2 text-center text-xs text-[var(--color-text-muted)]">
          {sheets} {sheets > 1 ? 'pages' : 'page'}, 210 × 297 mm
        </p>
      </div>
      {options.both_sides && (
        <p className="text-xs text-[var(--color-text-muted)]">
          À l’impression, choisissez « Recto verso, bord long ».
        </p>
      )}
    </section>
  )
}

function Choice<T extends string | number | boolean>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string
  value: T
  choices: [T, string][]
  onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {choices.map(([choice, text]) => (
        <label
          key={String(choice)}
          className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm"
        >
          <input
            type="radio"
            name={label}
            checked={value === choice}
            onChange={() => onChange(choice)}
            className="size-4 accent-[var(--color-primary)]"
          />
          {text}
        </label>
      ))}
    </fieldset>
  )
}

const CARD = { width: 85.6, height: 54 }

function SheetSketch({ options, count }: { options: PrintOptions; count: number }) {
  const rows = options.per_page / 2
  const gap = options.per_page === 10 ? 3 : 8
  const left = (210 - 2 * CARD.width - gap) / 2
  const top = (297 - rows * CARD.height - (rows - 1) * gap) / 2
  const shown = Math.min(count, options.per_page)
  return (
    <svg viewBox="0 0 210 297" className="w-32 bg-white shadow-sm" aria-hidden="true">
      {Array.from({ length: options.per_page }, (_, index) => {
        const x = left + (index % 2) * (CARD.width + gap)
        const y = top + Math.floor(index / 2) * (CARD.height + gap)
        const isUsed = index < shown
        return (
          <g key={index}>
            <rect
              x={x}
              y={y}
              {...CARD}
              fill={isUsed ? '#e8f0fb' : 'none'}
              stroke={isUsed ? '#0b4a9a' : '#c4cfde'}
              strokeDasharray={isUsed ? undefined : '4 3'}
            />
            {isUsed && (
              <>
                <path d={`M${x + 5} ${y + 17}h20v28h-20z`} fill="#c4d6ee" />
                <path
                  d={`M${x + 5} ${y + 8}h45M${x + 32} ${y + 22}h40M${x + 32} ${y + 32}h30M${x + 32} ${y + 42}h25`}
                  stroke="#a9b8cf"
                  strokeWidth="3"
                />
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}
