import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { ClassroomDto } from '../../api/generated/schema'
import { Card, CardContent, ActionIcon } from '../../components/ui'
import type { ClassroomForm } from './useClassroomForm'

interface ClassroomCardProps {
  classroom: ClassroomDto
  getNotebookColor: (levelId: string | undefined) => string
  canManage: boolean
  form: ClassroomForm
  setDeleteError: Dispatch<SetStateAction<string | null>>
  setDeleteTarget: Dispatch<SetStateAction<ClassroomDto | null>>
}

export function ClassroomCard({
  classroom,
  getNotebookColor,
  canManage,
  form,
  setDeleteError,
  setDeleteTarget,
}: ClassroomCardProps) {
  return (
    <Card className="overflow-hidden flex flex-col hover:shadow-md transition-shadow">
      <div
        className="h-40 p-5 pl-10 flex items-center justify-center bg-[linear-gradient(to_right,rgb(0_0_0/0.28)_0_20px,transparent_20px)]"
        style={{ backgroundColor: getNotebookColor(classroom.level) }}
      >
        <div className="w-full max-w-52 min-w-0 bg-white rounded px-4 py-2.5 text-center shadow-sm">
          <h2 className="font-cursive text-3xl leading-[1.6] [-webkit-text-stroke:0.6px] text-[var(--color-text)] truncate">
            {classroom.name}
          </h2>
          <p className="text-xs font-medium text-[var(--color-text-muted)] truncate">
            {classroom.level_name} · {classroom.academic_year_label}
          </p>
        </div>
      </div>
      <CardContent className="p-4 flex-1 flex flex-col justify-between">
        <dl className="grid grid-cols-3 gap-2 py-2 text-center border-b border-[var(--color-border)]">
          {[
            { label: 'Élèves inscrits', value: classroom.students_count },
            { label: 'Capacité', value: classroom.capacity },
            { label: 'Matières', value: classroom.subjects_count },
          ].map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs text-[var(--color-text-muted)]">{label}</dt>
              <dd className="mt-0.5 text-sm font-bold text-[var(--color-text)]">{value ?? '—'}</dd>
            </div>
          ))}
        </dl>

        <div className="pt-3 flex flex-wrap items-center justify-between gap-x-3">
          <Link
            to={`/classrooms/${classroom.id}`}
            className="text-action text-[var(--color-primary)]"
          >
            <ActionIcon name="view" />
            Voir le détail
          </Link>
          {canManage && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="text-action text-[var(--color-action)]"
                onClick={() => form.openEditModal(classroom)}
                aria-label={`Modifier ${classroom.name}`}
              >
                <ActionIcon name="edit" />
                Modifier
              </button>
              <button
                type="button"
                className="text-action text-[var(--color-danger)]"
                onClick={() => {
                  setDeleteError(null)
                  setDeleteTarget(classroom)
                }}
                aria-label={`Supprimer ${classroom.name}`}
              >
                <ActionIcon name="delete" />
                Supprimer
              </button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
