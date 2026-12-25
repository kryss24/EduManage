import type { SupportStatus } from '../../api/types/support'
import { useSupportRequestsQuery } from './hooks'

const TABS: { status: SupportStatus; label: string }[] = [
  { status: 'WAITING_SCHOOL', label: 'À traiter' },
  { status: 'WAITING_PARENT', label: 'En attente du parent' },
  { status: 'RESOLVED', label: 'Réglées' },
]

function StatusTab({
  status,
  label,
  isActive,
  onSelect,
}: {
  status: SupportStatus
  label: string
  isActive: boolean
  onSelect: () => void
}) {
  const count = useSupportRequestsQuery('school', { status }).data?.count
  return (
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onSelect}
      className={`min-h-10 cursor-pointer border-b-2 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
        isActive
          ? 'border-[var(--color-accent)] font-semibold text-[var(--color-brand-navy)]'
          : 'border-transparent text-[#4b5563] hover:text-[var(--color-brand-navy)]'
      }`}
    >
      {label}
      {count !== undefined && ` (${count})`}
    </button>
  )
}

export function SupportFilters({
  status,
  search,
  onStatus,
  onSearch,
}: {
  status: SupportStatus
  search: string
  onStatus: (status: SupportStatus) => void
  onSearch: (search: string) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[var(--color-ruling)] pb-3">
      <div
        role="group"
        aria-label="Statut des demandes"
        className="flex flex-wrap gap-x-4 [&>*+*]:relative sm:[&>*+*]:before:absolute [&>*+*]:before:top-3 [&>*+*]:before:-left-2 [&>*+*]:before:h-4 [&>*+*]:before:w-px [&>*+*]:before:bg-[#b9c6d8]"
      >
        {TABS.map((tab) => (
          <StatusTab
            key={tab.status}
            {...tab}
            isActive={tab.status === status}
            onSelect={() => onStatus(tab.status)}
          />
        ))}
      </div>
      <input
        type="search"
        aria-label="Chercher une demande"
        placeholder="Objet ou nom du parent"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        className="writing-line min-h-10 w-full text-sm sm:w-72"
      />
    </div>
  )
}
