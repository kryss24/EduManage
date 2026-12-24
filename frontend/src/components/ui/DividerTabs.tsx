import { useId, type ReactNode } from 'react'

export interface DividerTab<T extends string> {
  id: T
  label: string
}

export interface DividerTabsProps<T extends string> {
  label: string
  tabs: DividerTab<T>[]
  active: T
  onChange: (tab: T) => void
  /** Sans marge intérieure : le contenu va jusqu'aux bords de la feuille. */
  flush?: boolean
  children: ReactNode
}

/** Onglets d'intercalaire de classeur, attachés à la feuille de contenu. */
export function DividerTabs<T extends string>({
  label,
  tabs,
  active,
  onChange,
  flush = false,
  children,
}: DividerTabsProps<T>) {
  const baseId = useId()

  return (
    <div>
      <div className="no-print overflow-x-auto">
        <div role="tablist" aria-label={label} className="flex w-max gap-1.5 px-2 sm:px-3">
          {tabs.map((tab) => {
            const isActive = tab.id === active
            return (
              <button
                key={tab.id}
                id={`${baseId}-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`${baseId}-panel`}
                onClick={() => onChange(tab.id)}
                className={`relative rounded-t-lg border border-b-0 px-4 py-2.5 text-sm font-medium whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--color-primary)] ${
                  isActive
                    ? 'z-10 border-[var(--color-border)] bg-[var(--color-surface)] font-semibold text-[var(--color-brand-navy)]'
                    : 'border-[var(--color-ruling)] bg-[var(--color-primary-light)]/60 text-[var(--color-text-muted)] hover:text-[var(--color-brand-navy)]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>
      <div
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-${active}`}
        className={`rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs ${
          flush ? 'overflow-hidden' : 'p-3 sm:p-6'
        }`}
      >
        {children}
      </div>
    </div>
  )
}
