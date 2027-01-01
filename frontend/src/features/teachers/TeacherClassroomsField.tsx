import type { ClassroomDto } from '../../api/generated/schema'

interface TeacherClassroomsFieldProps {
  classrooms: ClassroomDto[]
  selectedIds: string[]
  onToggle: (id: string) => void
  error?: string
}

export function TeacherClassroomsField({
  classrooms,
  selectedIds,
  onToggle,
  error,
}: TeacherClassroomsFieldProps) {
  return (
    <div>
      <span className="block text-sm font-medium text-[var(--color-text)] mb-2">
        Classes affectées (année active)
      </span>
      {classrooms.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Aucune classe disponible pour l’année active.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]">
          {classrooms.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={selectedIds.includes(c.id)}
                onChange={() => onToggle(c.id)}
                className="rounded border-[var(--color-border)]"
              />
              <span>{c.name}</span>
            </label>
          ))}
        </div>
      )}
      {error && <p className="text-xs text-[var(--color-danger)] mt-1">{error}</p>}
    </div>
  )
}
