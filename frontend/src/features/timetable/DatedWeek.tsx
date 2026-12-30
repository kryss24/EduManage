import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  DirectionLessonDto,
  PeriodDto,
  RoomDto,
  TimetableScope,
} from '../../api/types/timetable'
import { Alert } from '../../components/ui'
import { addDays, dayName, mondayOf } from '../../utils/week'
import { ChangePanel } from './ChangePanel'
import { useWeekQuery } from './hooks'
import { changeText, isOff } from './lessons'
import { WeekChanges } from './WeekChanges'
import { WeekGrid } from './WeekGrid'

interface DatedWeekProps {
  scope: TimetableScope
  scopeName: string
  date: string
  rooms: RoomDto[]
}

const placeOf = (lesson: DirectionLessonDto) => `${lesson.entry} ${lesson.date} ${lesson.period}`

/** Une semaine précise : les cours, et ce qui y change. */
export function DatedWeek({ scope, scopeName, date, rooms }: DatedWeekProps) {
  const query = useWeekQuery(scope, date)
  const [selected, setSelected] = useState<string | null>(null)
  const week = query.data

  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!week) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement de la semaine...
      </p>
    )
  }

  const monday = mondayOf(date)
  const dateOf = (day: number) => addDays(monday, day - 1)
  const lesson = week.lessons.find((l) => placeOf(l) === selected)

  const renderCell = (day: number, period: PeriodDto) => (
    <div className="space-y-1">
      {week.lessons
        .filter((l) => l.date === dateOf(day) && l.period === period.id)
        .map((l) => (
          <LessonCard
            key={placeOf(l)}
            lesson={l}
            kind={scope.kind}
            isSelected={placeOf(l) === selected}
            onSelect={() => setSelected(placeOf(l))}
          />
        ))}
    </div>
  )

  return (
    <>
      {week.lessons.length === 0 && (
        <Alert variant="info">Aucun cours cette semaine : elle est vide ou hors de l’année.</Alert>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-12">
        <div className={`min-w-0 space-y-6 ${lesson ? 'xl:col-span-8' : 'xl:col-span-12'}`}>
          <WeekGrid
            caption={`Semaine du ${monday}, ${scopeName}`}
            days={week.school_days.map((day) => ({
              day,
              label: `${dayName(day)} ${Number(dateOf(day).slice(8))}`,
            }))}
            periods={week.periods}
            renderCell={renderCell}
          />
          <WeekChanges lessons={week.lessons} periods={week.periods} />
        </div>
        {lesson && (
          <div className="min-w-0 xl:col-span-4">
            <ChangePanel
              key={selected}
              lesson={lesson}
              periods={week.periods}
              rooms={rooms}
              onClose={() => setSelected(null)}
            />
          </div>
        )}
      </div>
    </>
  )
}

interface LessonCardProps {
  lesson: DirectionLessonDto
  kind: TimetableScope['kind']
  isSelected: boolean
  onSelect: () => void
}

function LessonCard({ lesson, kind, isSelected, onSelect }: LessonCardProps) {
  const change = changeText(lesson)
  const off = isOff(lesson)
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      className={`block w-full cursor-pointer rounded-lg border p-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
        isSelected
          ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)] ring-1 ring-[var(--color-primary)]'
          : 'border-transparent bg-[var(--color-bg)] hover:border-[var(--color-border)]'
      }`}
    >
      <span
        className={`block text-sm font-semibold ${off ? 'text-[var(--color-text-muted)] line-through' : ''}`}
      >
        {lesson.subject_name}
      </span>
      {kind !== 'classroom' && <span className="block">{lesson.classroom_name}</span>}
      {change ? (
        <span
          className={`block font-medium ${
            lesson.status === 'CANCELLED'
              ? 'text-[var(--color-danger)]'
              : 'text-[var(--color-primary)]'
          }`}
        >
          {change}
        </span>
      ) : (
        kind !== 'teacher' && <span className="block">{lesson.teacher_name}</span>
      )}
      {kind !== 'room' && !off && lesson.room_name && (
        <span className="block text-[var(--color-text-muted)]">{lesson.room_name}</span>
      )}
    </button>
  )
}
