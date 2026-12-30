import type { ReactNode } from 'react'

/** Lignes du brouillon ; `edited` est l'identifiant de la ligne ouverte. */
export interface EditableRows<T> {
  rows: T[]
  edited: string | null
  onEdit: (id: string | null) => void
  onSave: (row: T) => void
}

/** Tableau des réglages, avec ses lignes de saisie. Sur téléphone, les actions passent dessous. */
export function SettingsTable({
  caption,
  columns,
  children,
}: {
  caption: string
  columns: string[]
  children: ReactNode
}) {
  return (
    <div className="relative overflow-x-auto rounded-xl border border-[var(--color-border)]">
      <table className="w-full text-left text-sm max-sm:block max-sm:[&_td]:p-0 max-sm:[&_td:last-child]:basis-full max-sm:[&_tr]:flex max-sm:[&_tr]:flex-wrap max-sm:[&_tr]:items-center max-sm:[&_tr]:gap-x-4 max-sm:[&_tr]:gap-y-1.5 max-sm:[&_tr]:px-4 max-sm:[&_tr]:py-2.5">
        <caption className="sr-only">{caption}</caption>
        <thead className="max-sm:sr-only bg-[var(--color-bg)] text-[var(--color-text-muted)]">
          <tr>
            {columns.map((title) => (
              <th key={title} scope="col" className="px-4 py-2.5 font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-sm:block divide-y divide-[var(--color-ruling)]">{children}</tbody>
      </table>
    </div>
  )
}

export function RowAction({
  label,
  target,
  danger = false,
  disabled,
  onClick,
}: {
  label: string
  /** Ligne concernée, pour les lecteurs d'écran */
  target: string
  danger?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={`${label} ${target}`}
      disabled={disabled}
      onClick={onClick}
      className={`text-action text-sm ${
        danger ? 'text-[var(--color-danger)]' : 'text-[var(--color-primary)]'
      }`}
    >
      {label}
    </button>
  )
}
