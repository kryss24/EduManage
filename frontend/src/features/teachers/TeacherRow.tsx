import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { ClassroomDto } from '../../api/generated/schema'
import type { TeacherDto } from '../../api/types/teachersSubjects'
import { PersonAvatar, SectionStamp } from '../../components/ui'
import { SECTION_LABELS, formatMoney } from '../../utils/formatters'
import { ClassroomLabel } from '../academics/ClassroomLabel'
import { PAGE_SIZE } from './pageSize'

interface TeacherRowProps {
  teacher: TeacherDto
  page: number
  index: number
  getNotebookColor: (levelId: string | undefined) => string
  classrooms: ClassroomDto[]
  showSalaryColumn: boolean
  canWrite: boolean
  setEditingTeacher: Dispatch<SetStateAction<TeacherDto | null>>
  setFormOpen: Dispatch<SetStateAction<boolean>>
  setDeleteError: Dispatch<SetStateAction<string | null>>
  setDeleteTarget: Dispatch<SetStateAction<TeacherDto | null>>
}

export function TeacherRow({
  teacher,
  page,
  index,
  getNotebookColor,
  classrooms,
  showSalaryColumn,
  canWrite,
  setEditingTeacher,
  setFormOpen,
  setDeleteError,
  setDeleteTarget,
}: TeacherRowProps) {
  return (
    <tr className="hover:bg-[var(--color-bg)]">
      <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
        {(page - 1) * PAGE_SIZE + index + 1}
      </td>
      <th scope="row" className="px-4 py-2.5 whitespace-nowrap">
        <div className="flex items-center gap-3">
          <PersonAvatar firstName={teacher.first_name} lastName={teacher.last_name} />
          <div>
            <Link
              to={`/teachers/${teacher.id}`}
              className="font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
            >
              {teacher.last_name} {teacher.first_name}
            </Link>
            {!teacher.is_active && (
              <span className="ml-2 text-xs font-normal text-[var(--color-text-muted)]">
                Inactif
              </span>
            )}
            <div className="text-xs font-normal text-[var(--color-text-muted)]">
              {teacher.email}
            </div>
          </div>
        </div>
      </th>
      <td className="px-4 py-3">
        {teacher.assignments.length === 0 ? (
          <span className="text-xs text-[var(--color-text-muted)]">Aucune classe</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {teacher.assignments.map((a) => (
              <ClassroomLabel
                key={a.id}
                name={a.classroom_name}
                color={getNotebookColor(classrooms.find((c) => c.id === a.classroom)?.level)}
              />
            ))}
          </div>
        )}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-muted)]">
        <span aria-hidden="true" className="mr-2">
          <SectionStamp section={teacher.language_section} />
        </span>
        {SECTION_LABELS[teacher.language_section]}
      </td>
      {showSalaryColumn && (
        <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
          {teacher.monthly_salary !== undefined && teacher.monthly_salary !== null ? (
            <span className="font-medium text-[var(--color-text)]">
              {formatMoney(teacher.monthly_salary)}
            </span>
          ) : (
            <span className="text-[var(--color-text-muted)]">Non défini</span>
          )}
        </td>
      )}
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-3">
          <Link to={`/teachers/${teacher.id}`} className="text-action text-[var(--color-primary)]">
            Voir
          </Link>
          {canWrite && (
            <>
              <button
                type="button"
                className="text-action text-[var(--color-action)]"
                aria-label={`Modifier ${teacher.first_name} ${teacher.last_name}`}
                onClick={() => {
                  setEditingTeacher(teacher)
                  setFormOpen(true)
                }}
              >
                Modifier
              </button>
              <button
                type="button"
                className="text-action text-[var(--color-danger)]"
                aria-label={`Supprimer ${teacher.first_name} ${teacher.last_name}`}
                onClick={() => {
                  setDeleteError(null)
                  setDeleteTarget(teacher)
                }}
              >
                Supprimer
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  )
}
