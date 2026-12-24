import type { Dispatch, SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import type { ClassroomDto } from '../../api/generated/schema'
import type { StudentListItemDto } from '../../api/types/students'
import { PersonAvatar } from '../../components/ui'
import { ClassroomLabel } from '../academics/ClassroomLabel'
import { PAGE_SIZE } from './pageSize'

interface StudentsTableProps {
  students: StudentListItemDto[]
  page: number
  getNotebookColor: (levelId: string | undefined) => string
  classrooms: ClassroomDto[]
  canWrite: boolean
  setPhotoTarget: Dispatch<SetStateAction<StudentListItemDto | null>>
  setEditingStudent: Dispatch<SetStateAction<StudentListItemDto | null>>
  setFormOpen: Dispatch<SetStateAction<boolean>>
  setDeleteError: Dispatch<SetStateAction<string | null>>
  setDeleteTarget: Dispatch<SetStateAction<StudentListItemDto | null>>
}

export function StudentsTable({
  students,
  page,
  getNotebookColor,
  classrooms,
  canWrite,
  setPhotoTarget,
  setEditingStudent,
  setFormOpen,
  setDeleteError,
  setDeleteTarget,
}: StudentsTableProps) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Liste des élèves">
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
              Élève
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Classe
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Année
            </th>
            <th scope="col" className="px-4 py-3 font-semibold text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-ruling)]">
          {students.map((student, index) => (
            <tr key={student.id} className="hover:bg-[var(--color-bg)]">
              <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                {(page - 1) * PAGE_SIZE + index + 1}
              </td>
              <th scope="row" className="px-4 py-2.5 whitespace-nowrap">
                <div className="flex items-center gap-3">
                  <PersonAvatar
                    firstName={student.first_name}
                    lastName={student.last_name}
                    photoUrl={student.photo_url}
                  />
                  <div className="sm:flex sm:items-baseline sm:gap-2">
                    <Link
                      to={`/students/${student.id}`}
                      className="font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] hover:underline"
                    >
                      {student.last_name} {student.first_name}
                    </Link>
                    <div className="text-xs font-normal text-[var(--color-text-muted)]">
                      {student.matricule}
                    </div>
                  </div>
                </div>
              </th>
              <td className="px-4 py-3">
                {student.current_enrollment ? (
                  <ClassroomLabel
                    name={student.current_enrollment.classroom_name}
                    color={getNotebookColor(
                      classrooms.find((c) => c.id === student.current_enrollment?.classroom)?.level,
                    )}
                  />
                ) : (
                  <span className="text-xs text-[var(--color-text-muted)]">Non inscrit</span>
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-[var(--color-text-muted)]">
                {student.current_enrollment?.academic_year_label ?? '—'}
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-3">
                  <Link
                    to={`/students/${student.id}`}
                    className="text-action text-[var(--color-primary)]"
                  >
                    Voir
                  </Link>
                  {canWrite && (
                    <>
                      <button
                        type="button"
                        className="text-action text-[var(--color-action)]"
                        aria-label={`Photo de ${student.first_name} ${student.last_name}`}
                        onClick={() => setPhotoTarget(student)}
                      >
                        Photo
                      </button>
                      <button
                        type="button"
                        className="text-action text-[var(--color-action)]"
                        aria-label={`Modifier ${student.first_name} ${student.last_name}`}
                        onClick={() => {
                          setEditingStudent(student)
                          setFormOpen(true)
                        }}
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        className="text-action text-[var(--color-danger)]"
                        aria-label={`Supprimer ${student.first_name} ${student.last_name}`}
                        onClick={() => {
                          setDeleteError(null)
                          setDeleteTarget(student)
                        }}
                      >
                        Supprimer
                      </button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
