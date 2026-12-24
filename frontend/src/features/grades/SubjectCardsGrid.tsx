import { Link } from 'react-router-dom'
import type { SubjectGradeStatusDto } from '../../api/types/grades'
import { Badge, Card, CardContent, EmptyState } from '../../components/ui'
import { formatGradeNumber } from '../../utils/gradeCalculations'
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
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {items.map((item) => {
        const entryUrl = `/grades/entry?subject=${encodeURIComponent(item.subject)}&sequence=${encodeURIComponent(sequenceId)}`
        const progressPercent =
          item.total_students > 0
            ? Math.round((item.graded_count / item.total_students) * 100)
            : 0

        return (
          <Card key={item.subject} className="overflow-hidden flex flex-col">
            <div className="px-4 py-3 bg-sky-50 border-b border-[var(--color-border)] flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="info">{item.classroom_name}</Badge>
                  <Badge variant="neutral">Coef. {item.coefficient}</Badge>
                </div>
                <HeadingTag className="mt-1.5 text-base font-bold text-[var(--color-text)] break-words">
                  {item.subject_name}
                </HeadingTag>
              </div>
              <GradeStatusBadge status={item.entry_status} />
            </div>

            <CardContent className="p-4 flex-1 flex flex-col justify-between gap-3">
              <div className="space-y-2 text-xs text-[var(--color-text-muted)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0">Enseignant ({item.teacher_section})</span>
                  <span className="font-medium text-[var(--color-text)] truncate text-right">
                    {item.teacher_name}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="shrink-0">Saisie</span>
                  <span className="font-medium text-[var(--color-text)] text-right">
                    {item.graded_count} / {item.total_students} notes ({progressPercent} %)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[var(--color-bg)] overflow-hidden border border-[var(--color-border)]">
                  <div
                    className="h-full bg-[var(--color-primary)] transition-all"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex justify-between">
                  <span>Moyenne provisoire</span>
                  <span className="font-semibold text-[var(--color-text)]">
                    {item.class_average !== null
                      ? `${formatGradeNumber(item.class_average)} / 20`
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--color-border)] flex justify-end">
                <Link
                  to={entryUrl}
                  className="inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium bg-[var(--color-primary)] text-white hover:opacity-95"
                >
                  {item.can_edit ? 'Saisir les notes →' : 'Consulter la grille →'}
                </Link>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
