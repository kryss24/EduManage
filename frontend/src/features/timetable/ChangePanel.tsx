import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import * as api from '../../api/resources/timetable'
import type {
  DirectionLessonDto,
  LessonChangeInput,
  PeriodDto,
  RoomDto,
} from '../../api/types/timetable'
import { Alert, Button, Input } from '../../components/ui'
import { dayAndMonth, longDay } from '../../utils/week'
import { useTeachersQuery } from '../teachers/hooks'
import { useTimetableMutation } from './hooks'
import { changeText, hoursOf } from './lessons'
import { SelectField, SidePanel } from './SidePanel'

type Kind = LessonChangeInput['kind']

const KINDS: [Kind, string][] = [
  ['CANCELLED', 'Annuler le cours'],
  ['MOVED', 'Déplacer le cours'],
  ['REPLACED', 'Remplacer l’enseignant'],
]

interface ChangePanelProps {
  lesson: DirectionLessonDto
  periods: PeriodDto[]
  rooms: RoomDto[]
  onClose: () => void
}

export function ChangePanel(props: ChangePanelProps) {
  const { lesson, periods } = props
  const period = periods.find((p) => p.id === lesson.period)!
  const subtitle = `${lesson.subject_name}, ${longDay(lesson.date)}, ${hoursOf(period)}`
  return lesson.change ? (
    <ChangedLesson {...props} subtitle={subtitle} />
  ) : (
    <ChangeForm {...props} subtitle={subtitle} />
  )
}

/** Un cours ne change qu'une fois par date : il faut d'abord revenir au cours prévu. */
function ChangedLesson({ lesson, onClose, subtitle }: ChangePanelProps & { subtitle: string }) {
  const undo = useTimetableMutation(api.undoLessonChange)
  return (
    <SidePanel title="Cours déjà changé" subtitle={subtitle}>
      <div className="space-y-1 text-sm">
        <p className="font-medium">{changeText(lesson)}</p>
        {lesson.reason && <p>Motif : {lesson.reason}</p>}
        <p className="text-[var(--color-text-muted)]">Par {lesson.changed_by_name}</p>
      </div>
      {undo.isError && <Alert variant="danger">{getHumanErrorMessage(undo.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          isLoading={undo.isPending}
          onClick={() => undo.mutate(lesson.change!, { onSuccess: onClose })}
        >
          Revenir au cours prévu
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </SidePanel>
  )
}

function ChangeForm({
  lesson,
  periods,
  rooms,
  onClose,
  subtitle,
}: ChangePanelProps & { subtitle: string }) {
  const [kind, setKind] = useState<Kind>('CANCELLED')
  const [substitute, setSubstitute] = useState('')
  const [newDate, setNewDate] = useState(lesson.date)
  const [newPeriod, setNewPeriod] = useState('')
  const [newRoom, setNewRoom] = useState('')
  const [reason, setReason] = useState('')
  const teachers =
    useTeachersQuery({ is_active: true, page_size: 100, ordering: 'last_name' }).data?.results ?? []
  const change = useTimetableMutation(api.changeLesson)
  const isComplete = { CANCELLED: true, REPLACED: substitute, MOVED: newDate && newPeriod }[kind]

  const handleSubmit = () => {
    const base = { entry: lesson.entry, date: lesson.date, ...(reason.trim() && { reason }) }
    const input: LessonChangeInput =
      kind === 'REPLACED'
        ? { ...base, kind, substitute }
        : kind === 'MOVED'
          ? {
              ...base,
              kind,
              new_date: newDate,
              new_period: newPeriod,
              ...(newRoom && { new_room: newRoom }),
            }
          : { ...base, kind }
    change.mutate(input, { onSuccess: onClose })
  }

  return (
    <SidePanel title="Changer ce cours" subtitle={subtitle} onSubmit={handleSubmit}>
      <fieldset className="space-y-2">
        <legend className="sr-only">Changement</legend>
        {KINDS.map(([value, label]) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-[var(--color-border)] px-3 text-sm font-medium has-checked:border-[var(--color-primary)] has-checked:bg-[var(--color-primary-light)]"
          >
            <input
              type="radio"
              name="lesson-change"
              checked={kind === value}
              onChange={() => {
                setKind(value)
                change.reset()
              }}
              className="size-4 accent-[var(--color-primary)]"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {kind === 'REPLACED' && (
        <SelectField
          label="Remplaçant"
          required
          value={substitute}
          onChange={(event) => setSubstitute(event.target.value)}
        >
          <option value="" disabled>
            Choisissez un enseignant
          </option>
          {teachers
            .map((t) => ({ id: t.id, name: `${t.first_name} ${t.last_name}` }))
            .filter(({ name }) => name !== lesson.teacher_name)
            .map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
        </SelectField>
      )}
      {kind === 'MOVED' && (
        <>
          <Input
            type="date"
            label="Nouvelle date"
            required
            value={newDate}
            onChange={(event) => setNewDate(event.target.value)}
          />
          <SelectField
            label="Nouvel horaire"
            required
            value={newPeriod}
            onChange={(event) => setNewPeriod(event.target.value)}
          >
            <option value="" disabled>
              Choisissez un horaire
            </option>
            {periods
              .filter((p) => !p.is_break)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {hoursOf(p)}
                </option>
              ))}
          </SelectField>
          <SelectField
            label="Salle"
            value={newRoom}
            onChange={(event) => setNewRoom(event.target.value)}
          >
            <option value="">
              {lesson.room_name ? `La même (${lesson.room_name})` : 'Aucune salle'}
            </option>
            {rooms
              .filter((r) => r.is_active && r.name !== lesson.room_name)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </SelectField>
        </>
      )}
      <Input
        label="Motif (facultatif)"
        maxLength={200}
        placeholder="Ex. Absence justifiée, formation..."
        helperText="Lu par la direction seulement."
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <p className="rounded-lg bg-[var(--color-bg)] p-3 text-sm">
        Ce changement vaut seulement pour le {dayAndMonth(lesson.date)}. Les parents et les
        enseignants le voient dans l’emploi du temps.
      </p>
      {change.isError && <Alert variant="danger">{getHumanErrorMessage(change.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isLoading={change.isPending} disabled={!isComplete}>
          Enregistrer le changement
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Annuler
        </Button>
      </div>
    </SidePanel>
  )
}
