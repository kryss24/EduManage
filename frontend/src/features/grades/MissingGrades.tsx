import type { GradeWorkflowMissingSubjectDto } from '../../api/types/grades'

/** Matières incomplètes, quand la validation ou la publication est refusée. */
export function MissingGrades({ items }: { items: GradeWorkflowMissingSubjectDto[] }) {
  if (items.length === 0) return null
  return (
    <ul className="mt-2 list-disc pl-5 text-sm">
      {items.map((item) => (
        <li key={item.subject}>
          {item.subject_name} : {item.missing_count} note{item.missing_count > 1 ? 's' : ''}{' '}
          manquante{item.missing_count > 1 ? 's' : ''}
        </li>
      ))}
    </ul>
  )
}
