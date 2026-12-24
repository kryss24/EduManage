import type { ParentChildDto } from '../../api/types/parent'

/** Intercalaires du carnet : un par enfant. */
export function ParentChildSelector({
  childrenList,
  selectedStudentId,
  onSelect,
}: {
  childrenList: ParentChildDto[]
  selectedStudentId: string
  onSelect: (studentId: string) => void
}) {
  if (childrenList.length < 2) return null

  return (
    <div className="overflow-x-auto">
      <div role="group" aria-label="Sélecteur d’enfant" className="flex w-max gap-1.5 px-3">
        {childrenList.map((child) => {
          const isSelected = child.student_id === selectedStudentId
          const sameFirstName = childrenList.some(
            (c) => c !== child && c.first_name === child.first_name,
          )
          return (
            <button
              key={child.student_id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(child.student_id)}
              className={`relative min-h-11 rounded-t-lg border border-b-0 px-5 text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--color-primary)] ${
                isSelected
                  ? 'top-px z-10 border-[var(--color-border)] bg-[var(--color-surface)] font-bold text-[var(--color-brand-navy)]'
                  : 'border-[var(--color-ruling)] bg-[var(--color-primary-light)]/60 font-medium text-[#4b5563]'
              }`}
            >
              {sameFirstName ? `${child.first_name} ${child.last_name}` : child.first_name}
            </button>
          )
        })}
      </div>
    </div>
  )
}
