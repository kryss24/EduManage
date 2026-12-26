import type { ParentChildDto } from '../../api/types/parent'
import { SchoolLabel } from './SchoolLabel'
import { useParentSchools } from './schools'

/** Enfants du parent, rangés par école dès qu'il en a plusieurs. */
export function ChildrenBySchool({ childrenList }: { childrenList: ParentChildDto[] }) {
  const { schools, hasSeveral } = useParentSchools()
  if (!hasSeveral) return <ChildrenList childrenList={childrenList} />

  return (
    <div className="space-y-4">
      {schools.map(({ id, name }) => {
        const inSchool = childrenList.filter((child) => child.school === id)
        return (
          inSchool.length > 0 && (
            <div key={id}>
              <SchoolLabel schoolId={id} name={name} />
              <ChildrenList childrenList={inSchool} />
            </div>
          )
        )
      })}
      <p className="text-sm text-[var(--color-text-muted)]">
        Chaque école ne voit que ses propres élèves.
      </p>
    </div>
  )
}

function ChildrenList({ childrenList }: { childrenList: ParentChildDto[] }) {
  return (
    <ul className="divide-y divide-[var(--color-ruling)]">
      {childrenList.map((child) => {
        const teachers = [
          child.fr_teacher_name && `Français : ${child.fr_teacher_name}`,
          child.en_teacher_name && `Anglais : ${child.en_teacher_name}`,
        ].filter(Boolean)
        return (
          <li key={child.student_id} className="py-2.5">
            <p className="text-base font-semibold">
              {child.first_name} {child.last_name}, {child.classroom_name}
            </p>
            {teachers.length > 0 && (
              <p className="text-xs text-[var(--color-text-muted)]">{teachers.join(' · ')}</p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
