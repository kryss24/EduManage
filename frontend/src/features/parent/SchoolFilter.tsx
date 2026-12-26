import { SchoolMark } from './SchoolLabel'
import { useParentSchools } from './schools'

/** Intercalaires du carnet : toutes les écoles, ou une seule. */
export function SchoolFilter({
  selected,
  unreadBySchool,
  onSelect,
}: {
  selected: string | undefined
  unreadBySchool: Record<string, number>
  onSelect: (schoolId: string | undefined) => void
}) {
  const { schools, hasSeveral } = useParentSchools()
  if (!hasSeveral) return null

  const tab = (isSelected: boolean) =>
    `relative min-h-11 rounded-t-lg border border-b-0 px-3 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--color-primary)] ${
      isSelected
        ? 'top-px z-10 border-[var(--color-border)] bg-[var(--color-surface)] font-bold text-[var(--color-brand-navy)]'
        : 'border-[var(--color-ruling)] bg-[var(--color-primary-light)]/60 font-medium text-[#4b5563]'
    }`

  return (
    <div className="-mr-4 mt-3 -ml-4 overflow-x-auto border-b border-[var(--color-ruling)]">
      <div role="group" aria-label="Filtrer par école" className="flex w-max gap-1 px-4">
        <button
          type="button"
          aria-pressed={!selected}
          onClick={() => onSelect(undefined)}
          className={tab(!selected)}
        >
          Toutes
        </button>
        {schools.map(({ id, name }) => {
          const unread = unreadBySchool[id] ?? 0
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected === id}
              onClick={() => onSelect(id)}
              className={tab(selected === id)}
            >
              <SchoolMark schoolId={id} name={name} />
              {unread > 0 && (
                <>
                  <span aria-hidden="true"> · {unread}</span>
                  <span className="sr-only">{` (${unread} non lue${unread > 1 ? 's' : ''})`}</span>
                </>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
