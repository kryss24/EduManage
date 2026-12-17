import type { ParentChildDto } from '../../api/types/parent'

export function ParentChildSelector({
  childrenList,
  selectedStudentId,
  onSelect,
}: {
  childrenList: ParentChildDto[]
  selectedStudentId: string
  onSelect: (studentId: string) => void
}) {
  if (childrenList.length === 0) return null

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-[var(--color-text-muted)]">Enfant sélectionné</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Sélecteur d’enfant">
        {childrenList.map((child) => {
          const isSelected = child.student_id === selectedStudentId
          return (
            <button
              key={child.student_id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(child.student_id)}
              className={`min-h-10 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]'
              }`}
            >
              {child.first_name} {child.last_name} ({child.classroom_name})
            </button>
          )
        })}
      </div>
    </div>
  )
}
