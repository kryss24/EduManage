import type { ReactNode } from 'react'

/** Page du carnet de correspondance : une seule feuille, sans cartes empilées. */
export function ParentSheet({
  tabs,
  margin = false,
  children,
}: {
  tabs?: ReactNode
  /** Trace la marge orange du cahier à gauche du texte. */
  margin?: boolean
  children: ReactNode
}) {
  return (
    <div>
      {tabs}
      <div
        className={`border-y border-[var(--color-border)] bg-[var(--color-surface)] pt-4 pr-4 pb-8 ${
          margin ? 'sheet-margin pl-9' : 'pl-4'
        }`}
      >
        {children}
      </div>
    </div>
  )
}

export function SheetTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div>
      <h1 className="font-cursive text-2xl leading-relaxed text-[var(--color-brand-navy)]">
        {children}
      </h1>
      {note && <p className="text-sm text-[var(--color-text-muted)]">{note}</p>}
    </div>
  )
}

export function SheetSection({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mt-6 border-t border-[var(--color-ruling)] pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-cursive text-lg leading-relaxed text-[var(--color-brand-navy)]">
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  )
}

export function SheetLoading({ children }: { children: ReactNode }) {
  return (
    <p className="py-6 text-sm text-[var(--color-text-muted)]" role="status">
      {children}
    </p>
  )
}
