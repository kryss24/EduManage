import { getHumanErrorMessage } from '../../api/errors'
import * as api from '../../api/resources/timetable'
import type { DirectionLessonDto, PeriodDto } from '../../api/types/timetable'
import { Alert } from '../../components/ui'
import { longDay } from '../../utils/week'
import { useTimetableMutation } from './hooks'
import { changeText, hoursOf } from './lessons'

const TITLE = 'changes-of-week'

export function WeekChanges({
  lessons,
  periods,
}: {
  lessons: DirectionLessonDto[]
  periods: PeriodDto[]
}) {
  const undo = useTimetableMutation(api.undoLessonChange)
  // Un cours déplacé dans la même semaine y figure deux fois, pour un seul changement
  const changed = lessons.filter(
    (lesson, index) =>
      lesson.change && lessons.findIndex((l) => l.change === lesson.change) === index,
  )
  return (
    <section
      aria-labelledby={TITLE}
      className="no-print rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]"
    >
      <h2 id={TITLE} className="px-4 py-3 text-lg font-semibold">
        Changements de la semaine
      </h2>
      {undo.isError && (
        <div className="px-4 pb-3">
          <Alert variant="danger">{getHumanErrorMessage(undo.error)}</Alert>
        </div>
      )}
      {changed.length === 0 ? (
        <p className="border-t border-[var(--color-ruling)] px-4 py-3 text-sm text-[var(--color-text-muted)]">
          Aucun changement. Choisissez un cours dans la grille pour l’annuler, le déplacer ou le
          faire remplacer.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-[var(--color-ruling)] text-[var(--color-text-muted)]">
              <tr>
                {['Date', 'Cours', 'Changement', 'Auteur', 'Action'].map((title) => (
                  <th key={title} scope="col" className="px-4 py-2 font-medium">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-ruling)]">
              {changed.map((lesson) => (
                <tr key={lesson.change}>
                  <td className="px-4 py-3">
                    <span className="block first-letter:uppercase">{longDay(lesson.date)}</span>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {hoursOf(periods.find((p) => p.id === lesson.period)!)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {lesson.subject_name} ({lesson.classroom_name})
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        lesson.status === 'CANCELLED' ? 'text-[var(--color-danger)]' : undefined
                      }
                    >
                      {changeText(lesson)}
                    </span>
                    {lesson.reason && (
                      <span className="block text-xs text-[var(--color-text-muted)]">
                        {lesson.reason}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{lesson.changed_by_name}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={undo.isPending}
                      onClick={() => undo.mutate(lesson.change!)}
                      aria-label={`Revenir au cours prévu, ${lesson.subject_name}, ${longDay(lesson.date)}`}
                      className="text-action text-sm text-[var(--color-primary)]"
                    >
                      Revenir au cours prévu
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
