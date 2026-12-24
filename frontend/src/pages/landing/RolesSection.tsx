import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import { ROLE_TABS, type RoleTabId, type RoleTabContent } from './content'

interface RolesSectionProps {
  activeRole: RoleTabId
  setActiveRole: Dispatch<SetStateAction<RoleTabId>>
  selectedTab: RoleTabContent
  primaryDestination: string
}

export function RolesSection({
  activeRole,
  setActiveRole,
  selectedTab,
  primaryDestination,
}: RolesSectionProps) {
  return (
    <section
      id="roles"
      className="py-16 sm:py-20 bg-[var(--color-bg)] border-b border-[var(--color-border)]"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-hover)]">
            Expérience ciblée
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">
            Chaque acteur accède exactement à ses outils
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Choisir un profil utilisateur"
          className="flex flex-wrap gap-2"
        >
          {ROLE_TABS.map((tab) => {
            const isSelected = tab.id === activeRole
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveRole(tab.id)}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  isSelected
                    ? 'bg-[var(--color-primary-hover)] text-white shadow-xs'
                    : 'bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:bg-[var(--color-surface-muted)]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div
          role="tabpanel"
          aria-label={selectedTab.label}
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-xs"
        >
          <div className="lg:col-span-8 space-y-4">
            <h3 className="text-xl sm:text-2xl font-bold text-[var(--color-text)]">
              {selectedTab.headline}
            </h3>
            <p className="text-sm sm:text-base text-[var(--color-text-muted)] leading-relaxed">
              {selectedTab.summary}
            </p>
            <ul className="space-y-2.5 pt-1">
              {selectedTab.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-[var(--color-text)]"
                >
                  <svg
                    className="w-5 h-5 text-[var(--color-primary-hover)] shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-4 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] p-5 space-y-4">
            <div>
              <p className="text-xs font-medium text-[var(--color-text-muted)]">
                {selectedTab.metricLabel}
              </p>
              <p className="text-2xl font-extrabold text-[var(--color-primary-hover)] mt-1">
                {selectedTab.metricValue}
              </p>
            </div>
            <Link
              to={primaryDestination}
              className="w-full inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-semibold bg-[var(--color-primary-hover)] text-white hover:bg-[#021d42] transition-colors"
            >
              Essayer l’espace {selectedTab.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
