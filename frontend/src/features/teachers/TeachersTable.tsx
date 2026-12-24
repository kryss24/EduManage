import type { Dispatch, SetStateAction } from 'react'
import type { ClassroomDto } from '../../api/generated/schema'
import type { TeacherDto } from '../../api/types/teachersSubjects'
import { TeacherRow } from './TeacherRow'

interface TeachersTableProps {
  showSalaryColumn: boolean
  teachers: TeacherDto[]
  page: number
  getNotebookColor: (levelId: string | undefined) => string
  classrooms: ClassroomDto[]
  canWrite: boolean
  setEditingTeacher: Dispatch<SetStateAction<TeacherDto | null>>
  setFormOpen: Dispatch<SetStateAction<boolean>>
  setDeleteError: Dispatch<SetStateAction<string | null>>
  setDeleteTarget: Dispatch<SetStateAction<TeacherDto | null>>
}

export function TeachersTable({
  showSalaryColumn,
  teachers,
  page,
  getNotebookColor,
  classrooms,
  canWrite,
  setEditingTeacher,
  setFormOpen,
  setDeleteError,
  setDeleteTarget,
}: TeachersTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des enseignants">
      <table className="w-full text-sm text-left">
        <thead className="text-[var(--color-text-muted)] border-b border-[var(--color-ruling)]">
          <tr>
            <th
              scope="col"
              className="w-12 px-2 py-3 text-right font-normal border-r-2 border-[var(--color-accent)]/55"
            >
              N°
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Enseignant
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Classes
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Section
            </th>
            {showSalaryColumn && (
              <th scope="col" className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                Salaire mensuel
              </th>
            )}
            <th scope="col" className="px-4 py-3 font-semibold text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {teachers.map((teacher, index) => (
            <TeacherRow
              key={teacher.id}
              teacher={teacher}
              page={page}
              index={index}
              getNotebookColor={getNotebookColor}
              classrooms={classrooms}
              showSalaryColumn={showSalaryColumn}
              canWrite={canWrite}
              setEditingTeacher={setEditingTeacher}
              setFormOpen={setFormOpen}
              setDeleteError={setDeleteError}
              setDeleteTarget={setDeleteTarget}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}
