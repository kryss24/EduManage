interface SegmentsProps<T extends string> {
  /** Lu par les lecteurs d'écran */
  label: string
  options: [value: T, text: string][]
  value: T
  onChange: (value: T) => void
}

/** Deux ou trois vues d'une même liste. */
export function Segments<T extends string>({ label, options, value, onChange }: SegmentsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-fit max-w-full flex-wrap rounded-lg border border-[var(--color-border)] bg-white p-0.5"
    >
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className={`min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
            option === value ? 'bg-[var(--color-primary)] text-white' : 'hover:bg-[var(--color-bg)]'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
