import type { SubjectGradeStatusDto } from '../../api/types/grades'
import { ActionIcon } from '../../components/ui'
import { ClassroomLabel } from '../academics/ClassroomLabel'
import { SubjectCardsGrid } from './SubjectCardsGrid'

interface SubjectStatusGroupsProps {
  statusGroups: { classroom: string; name: string; items: SubjectGradeStatusDto[] }[]
  getClassroomColor: (classroomId: string) => string
  effectiveSequenceId: string
}

export function SubjectStatusGroups({
  statusGroups,
  getClassroomColor,
  effectiveSequenceId,
}: SubjectStatusGroupsProps) {
  return (
    <div className="divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
      {statusGroups.map((group, index) => (
        <details key={group.classroom} open={index === 0} className="group">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-1 py-3 text-sm focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]">
            <ClassroomLabel name={group.name} color={getClassroomColor(group.classroom)} />
            <span className="text-[var(--color-text-muted)]">
              {group.items.length} matière{group.items.length > 1 ? 's' : ''} ·{' '}
              {group.items.filter((item) => item.entry_status === 'COMPLETE').length} complète(s)
            </span>
            <ActionIcon
              name="chevron"
              className="ml-auto w-4 h-4 text-[var(--color-primary)] group-open:rotate-180"
            />
          </summary>
          <div className="pb-5 pt-1">
            <SubjectCardsGrid
              items={group.items}
              sequenceId={effectiveSequenceId}
              headingLevel="h3"
            />
          </div>
        </details>
      ))}
    </div>
  )
}
