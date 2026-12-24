import type { ReactNode } from 'react'

export interface SummaryItem {
  label: string
  value: ReactNode
  note?: ReactNode
  /** Avancement de 0 à 100, affiché sous la valeur. */
  progress?: number
}

export interface SummaryStripProps {
  items: SummaryItem[]
  /** Encadre le bandeau quand il n'est pas collé aux bords d'une feuille. */
  framed?: boolean
  /** Valeurs courtes : deux par ligne sur téléphone. */
  compact?: boolean
}

const COLUMNS: Record<number, string> = {
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
  5: 'sm:grid-cols-3 xl:grid-cols-5',
}

/** Bandeau de totaux d'un registre : une seule bande, séparée par des filets. */
export function SummaryStrip({ items, framed = false, compact = false }: SummaryStripProps) {
  return (
    <div
      className={`grid ${compact ? 'grid-cols-2 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2' : 'grid-cols-1'} gap-px bg-[var(--color-ruling)] ${COLUMNS[items.length] ?? ''} ${
        framed ? 'overflow-hidden rounded-lg border border-[var(--color-ruling)]' : ''
      }`}
    >
      {items.map((item) => (
        <div key={item.label} className="bg-[var(--color-surface)] px-4 py-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">{item.label}</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--color-brand-navy)]">
            {item.value}
          </p>
          {item.progress !== undefined && (
            <ProgressLine value={item.progress} className="mt-2" />
          )}
          {item.note && (
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">{item.note}</p>
          )}
        </div>
      ))}
    </div>
  )
}

export interface ProgressLineProps {
  value: number
  color?: string
  className?: string
}

/** Trait d'avancement décoratif : la valeur doit aussi être écrite à côté. */
export function ProgressLine({
  value,
  color = 'var(--color-primary)',
  className = '',
}: ProgressLineProps) {
  return (
    <div
      aria-hidden="true"
      className={`h-1 overflow-hidden rounded-full bg-[var(--color-ruling)] ${className}`}
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color }}
      />
    </div>
  )
}
