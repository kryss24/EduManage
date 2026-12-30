import type { ReactNode } from 'react'
import type { LessonDto, PeriodDto, WeekDto } from '../../api/types/timetable'
import { addDays, dayName, longDay, mondayOf, weekday } from '../../utils/week'
import { changeText, isOff } from './lessons'

interface DayAgendaProps<L extends LessonDto> {
  week: WeekDto<L>
  /** Jour choisi */
  date: string
  onChange: (date: string) => void
  renderDetail: (lesson: L) => ReactNode
  /** Texte propre à la vue, à la place de celui du changement */
  noteOf?: (lesson: L) => string | null
  /** Écrit dans les heures sans cours ; absent : l'heure n'est pas montrée */
  freeText?: string
}

/** Page de cahier d'un jour : l'heure dans la marge, le cours à droite. */
export function DayAgenda<L extends LessonDto>(props: DayAgendaProps<L>) {
  const { week, date, onChange, renderDetail, noteOf = changeText, freeText } = props
  const monday = mondayOf(date)
  const today = week.lessons.filter((lesson) => lesson.date === date)

  const renderPeriod = (period: PeriodDto) => {
    if (period.is_break) {
      return (
        <Row key={period.id} time={period.start_time} isBreak>
          {period.name}
        </Row>
      )
    }
    const lessons = today.filter((lesson) => lesson.period === period.id)
    if (lessons.length === 0) {
      return freeText ? (
        <Row key={period.id} time={period.start_time}>
          <span className="text-[var(--color-text-muted)]">{freeText}</span>
        </Row>
      ) : null
    }
    return lessons.map((lesson) => {
      const note = noteOf(lesson)
      const off = isOff(lesson)
      return (
        <Row key={`${lesson.entry}-${lesson.status}`} time={period.start_time}>
          <span
            className={`font-bold ${off ? 'text-[var(--color-text-muted)] line-through' : ''}`}
          >
            {lesson.subject_name}
          </span>
          {note && (
            <span
              className={`ml-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                lesson.status === 'CANCELLED'
                  ? 'bg-[var(--color-danger-light)] text-[#991b1b]'
                  : 'bg-[var(--color-primary-light)] text-[var(--color-primary)]'
              }`}
            >
              {note}
            </span>
          )}
          {!off && (
            <span className="block text-sm text-[var(--color-text-muted)]">
              {renderDetail(lesson)}
            </span>
          )}
        </Row>
      )
    })
  }

  return (
    <div>
      <div
        role="group"
        aria-label="Jour"
        className="flex gap-1 rounded-lg bg-[var(--color-primary-light)]/60 p-1"
      >
        {week.school_days.map((day) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === weekday(date)}
            aria-label={dayName(day)}
            onClick={() => onChange(addDays(monday, day - 1))}
            className={`min-h-11 flex-1 cursor-pointer rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
              day === weekday(date) ? 'bg-[var(--color-primary)] text-white' : ''
            }`}
          >
            {dayName(day).slice(0, 3)}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <WeekStep label="Semaine précédente" onClick={() => onChange(addDays(date, -7))}>
          ‹
        </WeekStep>
        <p aria-live="polite" className="text-sm font-medium first-letter:uppercase">
          {longDay(date)}
        </p>
        <WeekStep label="Semaine suivante" onClick={() => onChange(addDays(date, 7))}>
          ›
        </WeekStep>
      </div>
      {today.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--color-text-muted)]">
          Aucun cours ce jour-là.
        </p>
      ) : (
        <ul className="mt-2 border-t border-[var(--color-ruling)]">
          {week.periods.map(renderPeriod)}
        </ul>
      )}
    </div>
  )
}

function Row({
  time,
  isBreak = false,
  children,
}: {
  time: string
  isBreak?: boolean
  children: ReactNode
}) {
  return (
    <li className="grid grid-cols-[3.5rem_1fr] border-b border-[var(--color-ruling)]">
      <span
        className={`pr-3 text-right text-sm tabular-nums text-[var(--color-text-muted)] ${
          isBreak ? 'py-1' : 'py-2.5'
        }`}
      >
        {time}
      </span>
      <div
        className={`min-w-0 ruled-margin pl-3 ${
          isBreak ? 'py-1 text-sm text-[var(--color-text-muted)] italic' : 'py-2'
        }`}
      >
        {children}
      </div>
    </li>
  )
}

function WeekStep(props: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      className="size-11 cursor-pointer rounded-lg text-2xl leading-none text-[var(--color-primary)] hover:bg-[var(--color-primary-light)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
    >
      <span aria-hidden="true">{props.children}</span>
    </button>
  )
}
