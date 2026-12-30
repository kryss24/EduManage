import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type {
  PeriodDto,
  ScheduleSettingsDto,
  TimetableEntryDto,
  TimetableScope,
} from '../../api/types/timetable'
import { Alert } from '../../components/ui'
import { dayName } from '../../utils/week'
import { EntryPanel, type Slot } from './EntryPanel'
import { useEntriesQuery } from './hooks'
import { WeekGrid } from './WeekGrid'

interface UsualWeekProps {
  settings: ScheduleSettingsDto
  scope: TimetableScope
  scopeName: string
}

const FOCUS =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-primary)]'

/** La semaine qui se répète toute l'année. Un cours s'ajoute depuis la vue d'une classe. */
export function UsualWeek({ settings, scope, scopeName }: UsualWeekProps) {
  const { school_days, periods, rooms } = settings
  const query = useEntriesQuery(scope)
  const [slot, setSlot] = useState<Slot | null>(null)
  const entries = query.data ?? []
  const slots = school_days.length * periods.filter((p) => !p.is_break).length

  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>

  const renderCell = (day: number, period: PeriodDto) => {
    const entry = entries.find((e) => e.day === day && e.period === period.id)
    const isSelected = slot?.day === day && slot.period.id === period.id
    const place = `${dayName(day)} ${period.start_time}`
    const look = `flex h-full min-h-16 w-full cursor-pointer flex-col rounded px-2 py-1.5 ${FOCUS} ${
      isSelected
        ? 'bg-[var(--color-primary-light)] ring-2 ring-[var(--color-primary)] ring-inset'
        : ''
    }`
    if (entry) {
      return (
        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() =>
            setSlot({
              classroom: entry.classroom,
              classroomName: entry.classroom_name,
              day,
              period,
              entry,
            })
          }
          className={`${look} text-left hover:bg-[var(--color-bg)]`}
        >
          <span className="sr-only">{place} : </span>
          <span className="block text-sm font-semibold">{entry.subject_name}</span>
          <span className="block text-xs text-[var(--color-text-muted)]">
            {entryDetail(entry, scope)}
          </span>
        </button>
      )
    }
    if (scope.kind !== 'classroom') return null
    return (
      <button
        type="button"
        aria-label={`Ajouter un cours, ${place}`}
        aria-pressed={isSelected}
        onClick={() => setSlot({ classroom: scope.id, classroomName: scopeName, day, period })}
        className={`${look} items-center justify-center text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-primary)] print:invisible`}
      >
        Ajouter
      </button>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-[var(--color-border)] pb-3 text-sm">
        <p>
          {query.data
            ? `${entries.length} cours ${entries.length > 1 ? 'placés' : 'placé'} sur ${slots} cases`
            : 'Chargement des cours...'}
        </p>
        <Link
          to="/settings?tab=schedule"
          className="text-action no-print text-sm text-[var(--color-primary)]"
        >
          Régler les horaires et les salles
        </Link>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-12">
        <div className={`min-w-0 ${slot ? 'xl:col-span-8' : 'xl:col-span-12'}`}>
          <WeekGrid
            caption={`Semaine habituelle, ${scopeName}`}
            days={school_days.map((day) => ({ day, label: dayName(day) }))}
            periods={periods}
            renderCell={renderCell}
          />
        </div>
        {slot && (
          <div className="min-w-0 xl:col-span-4">
            <EntryPanel
              key={`${slot.day}-${slot.period.id}-${slot.entry?.id}`}
              slot={slot}
              rooms={rooms}
              usualRoom={mostUsedRoom(entries)}
              onClose={() => setSlot(null)}
            />
          </div>
        )}
      </div>
    </>
  )
}

/** La vue dit déjà la classe, l'enseignant ou la salle : on montre les deux autres. */
function entryDetail(entry: TimetableEntryDto, { kind }: TimetableScope): string {
  return [
    kind !== 'classroom' && entry.classroom_name,
    kind !== 'teacher' && entry.teacher_name,
    kind !== 'room' && entry.room_name,
  ]
    .filter(Boolean)
    .join(' · ')
}

function mostUsedRoom(entries: TimetableEntryDto[]): string {
  const counts = new Map<string, number>()
  for (const { room } of entries) if (room) counts.set(room, (counts.get(room) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}
