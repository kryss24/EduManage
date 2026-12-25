import { Fragment, type JSX } from 'react'
import type { ClassroomDto } from '../../api/generated/schema'
import type { SubjectDto } from '../../api/types/teachersSubjects'
import { ActionIcon } from '../../components/ui'
import { ClassroomLabel } from '../academics/ClassroomLabel'
import { formatCoefficientRange, type SubjectGroup } from './groupSubjects'

interface SubjectsTableProps {
  isGrouped: boolean
  subjects: SubjectDto[]
  renderSubjectCells: (subject: SubjectDto) => JSX.Element
  groups: SubjectGroup[]
  openGroups: string[]
  getNotebookColor: (levelId: string | undefined) => string
  classrooms: ClassroomDto[]
  toggleGroup: (key: string) => void
}

export function SubjectsTable({
  isGrouped,
  subjects,
  renderSubjectCells,
  groups,
  openGroups,
  getNotebookColor,
  classrooms,
  toggleGroup,
}: SubjectsTableProps) {
  return (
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
            Matière
          </th>
          <th scope="col" className="px-4 py-3 font-semibold">
            {isGrouped ? 'Classes' : 'Enseignant'}
          </th>
          <th scope="col" className="px-4 py-3 font-semibold">
            Coefficient
          </th>
          <th scope="col" className="px-4 py-3 font-semibold text-right">
            Actions
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--color-ruling)]">
        {!isGrouped &&
          subjects.map((subject, index) => (
            <tr key={subject.id} className="hover:bg-[var(--color-bg)]">
              <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                {index + 1}
              </td>
              <th scope="row" className="px-4 py-2.5 font-semibold text-[var(--color-text)]">
                {subject.name}
              </th>
              {renderSubjectCells(subject)}
            </tr>
          ))}
        {isGrouped &&
          groups.map((group, index) => {
            const isOpen = groups.length === 1 || openGroups.includes(group.key)
            return (
              <Fragment key={group.key}>
                <tr className="hover:bg-[var(--color-bg)]">
                  <td className="w-12 px-2 text-right tabular-nums text-[var(--color-text-muted)] border-r-2 border-[var(--color-accent)]/55">
                    {index + 1}
                  </td>
                  <th scope="row" className="px-4 py-3 font-semibold text-[var(--color-text)]">
                    {group.name}
                  </th>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {group.subjects.map((subject) => (
                        <ClassroomLabel
                          key={subject.id}
                          name={subject.classroom_name}
                          color={getNotebookColor(
                            classrooms.find((c) => c.id === subject.classroom)?.level,
                          )}
                        />
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-nums whitespace-nowrap">
                    {formatCoefficientRange(group.subjects)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {groups.length > 1 && (
                      <button
                        type="button"
                        className="text-action text-[var(--color-primary)]"
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? 'Refermer' : 'Voir par classe'} : ${group.name}`}
                        onClick={() => toggleGroup(group.key)}
                      >
                        {isOpen ? 'Refermer' : 'Voir par classe'}
                        <ActionIcon
                          name="chevron"
                          className={`w-3.5 h-3.5 ${isOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                    )}
                  </td>
                </tr>
                {isOpen &&
                  group.subjects.map((subject) => (
                    <tr key={subject.id} className="bg-[var(--color-bg)]">
                      <td className="w-12 border-r-2 border-[var(--color-accent)]/55" />
                      <th scope="row" className="py-2.5 pl-8 pr-4">
                        <ClassroomLabel
                          name={subject.classroom_name}
                          color={getNotebookColor(
                            classrooms.find((c) => c.id === subject.classroom)?.level,
                          )}
                        />
                      </th>
                      {renderSubjectCells(subject)}
                    </tr>
                  ))}
              </Fragment>
            )
          })}
      </tbody>
    </table>
  )
}
