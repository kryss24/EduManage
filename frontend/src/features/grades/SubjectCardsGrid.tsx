import { Link } from 'react-router-dom'
import type { SubjectGradeStatusDto } from '../../api/types/grades'
import { EmptyState, ProgressLine, SectionStamp } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { useClassroomColor } from '../academics/useClassroomColor'
import { GradeStatusBadge } from './GradeStatusBadge'

interface SubjectCardsGridProps {
  items: SubjectGradeStatusDto[]
  sequenceId: string
  headingLevel?: 'h2' | 'h3'
  emptyTitle?: string
  emptyDescription?: string
}

export function SubjectCardsGrid({
  items,
  sequenceId,
  headingLevel = 'h2',
  emptyTitle = 'Aucune matière disponible',
  emptyDescription = 'Aucune matière ne correspond à votre sélection pour cette classe.',
}: SubjectCardsGridProps) {
  const HeadingTag = headingLevel
  const getClassroomColor = useClassroomColor()
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {items.map((item) => {
        const entryUrl = `/grades/entry?subject=${encodeURIComponent(item.subject)}&sequence=${encodeURIComponent(sequenceId)}`
        const color = getClassroomColor(item.classroom)
        const progressPercent =
          item.total_students > 0
            ? Math.round((item.graded_count / item.total_students) * 100)
            : 0

        return (
          <div
            key={item.subject}
            className="flex flex-col rounded-lg border border-l-4 border-[var(--color-ruling)] bg-[var(--color-surface)] px-4 py-3.5"
            style={{ borderLeftColor: color }}
          >
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-bold" style={{ color }}>
                {item.classroom_name}
              </span>
              <span className="text-[var(--color-text-muted)]">Coef. {item.coefficient}</span>
            </div>
            <HeadingTag className="mt-1 text-base font-bold text-[var(--color-text)] break-words">
              {item.subject_name}
            </HeadingTag>
            <div className="mt-1">
              <GradeStatusBadge status={item.entry_status} />
            </div>

            <div className="mt-3 flex items-center gap-2 text-sm text-[var(--color-text)]">
              <span className="truncate">{item.teacher_name}</span>
              <SectionStamp section={item.teacher_section} />
            </div>

            <p className="mt-3 text-xs text-[var(--color-text-muted)]">
              {item.graded_count} / {item.total_students} notes
            </p>
            <ProgressLine value={progressPercent} color={color} className="mt-1.5" />

            <p className="mt-3 text-xs text-[var(--color-text-muted)]">
              Moyenne provisoire{' '}
              <span className="ml-1 text-sm font-bold text-[var(--color-danger)]">
                {item.class_average !== null ? formatGradeNumber(item.class_average) : '—'} / 20
              </span>
            </p>

            <div className="mt-3 border-t border-[var(--color-ruling)] pt-2.5">
              <Link to={entryUrl} className="text-action text-[var(--color-primary)]">
                {item.can_edit ? 'Saisir les notes' : 'Consulter la grille'}
              </Link>
            </div>
          </div>
        )
      })}
    </div>
  )
}
