import { useSearchParams } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import type { ScheduleSettingsDto, TimetableScopeKind } from '../../api/types/timetable'
import { useAuth } from '../../auth'
import { Alert, Button, EmptyState } from '../../components/ui'
import { toIsoDate } from '../../utils/week'
import { useAcademicContext } from '../academics/academicContextStore'
import { useClassroomsQuery } from '../academics/hooks'
import { VacantPosts } from '../newYear/VacantPosts'
import { useTeachersQuery } from '../teachers/hooks'
import { DatedWeek } from './DatedWeek'
import { useScheduleSettingsQuery } from './hooks'
import { UsualWeek } from './UsualWeek'
import { WeekPager } from './WeekPager'

const KINDS: [TimetableScopeKind, string][] = [
  ['classroom', 'Par classe'],
  ['teacher', 'Par enseignant'],
  ['room', 'Par salle'],
]
const VIEWS = [
  ['usual', 'Semaine habituelle'],
  ['dated', 'Semaine précise'],
] as const
const LABELS = { classroom: 'Classe', teacher: 'Enseignant', room: 'Salle' }
const EMPTY = {
  classroom: 'Aucune classe cette année',
  teacher: 'Aucun enseignant actif',
  room: 'Aucune salle',
}

export function TimetablePage() {
  const { effectiveSchoolId } = useAuth()
  const query = useScheduleSettingsQuery()
  if (!effectiveSchoolId) {
    return (
      <Alert variant="info" title="Sélection d'école requise">
        Sélectionnez une école dans la barre supérieure pour voir ses emplois du temps.
      </Alert>
    )
  }
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement de l’emploi du temps...
      </p>
    )
  }
  return <Timetable key={effectiveSchoolId} settings={query.data} />
}

/** Listes proposées pour chaque vue. */
function useChoices(settings: ScheduleSettingsDto) {
  const { activeYear } = useAcademicContext()
  const classrooms = useClassroomsQuery({
    academic_year: activeYear?.id,
    page_size: 100,
    ordering: 'level__order',
  }).data?.results
  const teachers = useTeachersQuery({ is_active: true, page_size: 100, ordering: 'last_name' }).data
    ?.results
  return {
    classroom: (classrooms ?? []).map(({ id, name }) => ({ id, name })),
    teacher: (teachers ?? []).map((t) => ({ id: t.id, name: `${t.first_name} ${t.last_name}` })),
    room: settings.rooms.map(({ id, name }) => ({ id, name })),
  }
}

function Timetable({ settings }: { settings: ScheduleSettingsDto }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const choices = useChoices(settings)
  const kind = KINDS.find(([key]) => searchParams.has(key))?.[0] ?? 'classroom'
  const chosen = choices[kind].find((c) => c.id === searchParams.get(kind)) ?? choices[kind][0]
  const date = searchParams.get('date')

  const show = (changes: { kind?: TimetableScopeKind; id?: string; date?: string | null }) => {
    const next = { kind, id: chosen?.id ?? '', date, ...changes }
    setSearchParams(
      { [next.kind]: changes.kind ? '' : next.id, ...(next.date && { date: next.date }) },
      { replace: true },
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Emploi du temps</h1>
        <div className="no-print flex flex-wrap items-center gap-3">
          <Segments
            label="Vue"
            options={KINDS}
            active={kind}
            onChange={(value) => show({ kind: value })}
          />
          <select
            aria-label={LABELS[kind]}
            value={chosen?.id ?? ''}
            onChange={(event) => show({ id: event.target.value })}
            className="min-h-10 max-w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm"
          >
            {choices[kind].map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <Button variant="secondary" disabled={!chosen} onClick={() => window.print()}>
            Imprimer
          </Button>
        </div>
      </div>
      <p className="hidden text-lg font-semibold print:block">{chosen?.name}</p>
      <div className="no-print flex flex-wrap items-center gap-3">
        <Segments
          label="Semaine"
          options={VIEWS}
          active={date ? 'dated' : 'usual'}
          onChange={(value) => show({ date: value === 'dated' ? toIsoDate(new Date()) : null })}
        />
        {date && (
          <WeekPager
            date={date}
            lastDay={settings.school_days.at(-1) ?? 5}
            onChange={(next) => show({ date: next })}
          />
        )}
      </div>
      {kind === 'classroom' && chosen && <VacantPosts classroom={chosen.id} />}
      <Content settings={settings} kind={kind} chosen={chosen} date={date} />
    </div>
  )
}

interface ContentProps {
  settings: ScheduleSettingsDto
  kind: TimetableScopeKind
  chosen?: { id: string; name: string }
  date: string | null
}

function Content({ settings, kind, chosen, date }: ContentProps) {
  if (!settings.periods.some((p) => !p.is_break)) {
    return (
      <EmptyState
        title="Commencez par les horaires"
        description="Ajoutez les plages horaires de l’école dans Paramètres, onglet « Horaires et salles »."
      />
    )
  }
  if (!chosen) return <EmptyState title={EMPTY[kind]} />
  const scope = { kind, id: chosen.id }
  return date ? (
    <DatedWeek
      key={`${chosen.id}-${date}`}
      scope={scope}
      scopeName={chosen.name}
      date={date}
      rooms={settings.rooms}
    />
  ) : (
    <UsualWeek key={chosen.id} settings={settings} scope={scope} scopeName={chosen.name} />
  )
}

interface SegmentsProps<T extends string> {
  label: string
  options: readonly (readonly [T, string])[]
  active: T
  onChange: (value: T) => void
}

function Segments<T extends string>({ label, options, active, onChange }: SegmentsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex max-w-full overflow-x-auto rounded-lg border border-[var(--color-border)] bg-white p-0.5"
    >
      {options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === active}
          onClick={() => onChange(value)}
          className={`min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
            value === active
              ? 'bg-[var(--color-primary)] text-white'
              : 'text-[var(--color-text)] hover:bg-[var(--color-bg)]'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
