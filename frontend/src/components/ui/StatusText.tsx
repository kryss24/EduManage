import type { ReactNode } from 'react'

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

const DOT_COLORS: Record<StatusTone, string> = {
  neutral: 'bg-slate-400',
  success: 'bg-[var(--color-success)]',
  warning: 'bg-[var(--color-accent)]',
  danger: 'bg-[var(--color-danger)]',
  info: 'bg-[var(--color-primary)]',
}

/** Statut écrit en toutes lettres, précédé d'une pastille de couleur. */
export function StatusText({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium ${
        tone === 'danger' ? 'text-[var(--color-danger)]' : 'text-[var(--color-text)]'
      }`}
    >
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT_COLORS[tone]}`} />
      {children}
    </span>
  )
}
