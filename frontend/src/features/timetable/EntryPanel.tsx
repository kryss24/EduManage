import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import * as api from '../../api/resources/timetable'
import type { PeriodDto, RoomDto, TimetableEntryDto } from '../../api/types/timetable'
import { Alert, Button } from '../../components/ui'
import { dayName } from '../../utils/week'
import { useAllSubjectsQuery } from '../subjects/hooks'
import { useEntriesQuery, useTimetableMutation } from './hooks'
import { hoursOf } from './lessons'
import { SelectField, SidePanel } from './SidePanel'

/** Case choisie ; `entry` si elle porte déjà un cours. */
export interface Slot {
  classroom: string
  classroomName: string
  day: number
  period: PeriodDto
  entry?: TimetableEntryDto
}

interface EntryPanelProps {
  slot: Slot
  rooms: RoomDto[]
  /** Salle proposée pour un nouveau cours : celle où la classe est d'habitude */
  usualRoom: string
  onClose: () => void
}

/** Autre cours au même moment, chez l'enseignant ou dans la salle. */
function useOther(kind: 'teacher' | 'room', id: string, { day, period, entry }: Slot) {
  const { data } = useEntriesQuery(id ? { kind, id } : null)
  return data?.find((e) => e.day === day && e.period === period.id && e.id !== entry?.id)
}

export function EntryPanel({ slot, rooms, usualRoom, onClose }: EntryPanelProps) {
  const { entry, day, period, classroom, classroomName } = slot
  const subjectsQuery = useAllSubjectsQuery({ classroom })
  const subjects = subjectsQuery.data ?? []
  const [chosenSubject, setChosenSubject] = useState(entry?.subject ?? '')
  const [room, setRoom] = useState(entry ? (entry.room ?? '') : usualRoom)
  const subject = subjects.find((s) => s.id === chosenSubject)
  const create = useTimetableMutation(api.createEntry)
  const update = useTimetableMutation(api.updateEntry)
  const remove = useTimetableMutation(api.deleteEntry)

  const teacherLesson = useOther('teacher', subject?.teacher ?? '', slot)
  const roomLesson = useOther('room', room, slot)
  const teacherError =
    teacherLesson &&
    `${teacherLesson.teacher_name} a déjà cours avec la classe ${teacherLesson.classroom_name} à cette heure.`
  const roomError =
    roomLesson && `Cette salle est déjà prise par la classe ${roomLesson.classroom_name}.`
  const error = create.error ?? update.error ?? remove.error ?? subjectsQuery.error
  const isBusy = create.isPending || update.isPending || remove.isPending

  const handleSubmit = () => {
    const input = { subject: chosenSubject, room: room || null }
    if (entry) update.mutate({ id: entry.id, ...input }, { onSuccess: onClose })
    else create.mutate({ ...input, day, period: period.id }, { onSuccess: onClose })
  }

  return (
    <SidePanel
      title={entry ? 'Modifier ce cours' : 'Ajouter un cours'}
      subtitle={`${dayName(day)} ${hoursOf(period)} · ${classroomName}`}
      onSubmit={handleSubmit}
    >
      <SelectField
        label="Matière"
        required
        value={chosenSubject}
        onChange={(event) => setChosenSubject(event.target.value)}
      >
        <option value="" disabled>
          Choisissez une matière
        </option>
        {subjects.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      {subjectsQuery.isSuccess && subjects.length === 0 && (
        <p className="text-sm">Cette classe n’a pas encore de matière.</p>
      )}
      <div className="text-sm">
        <p className="mb-1 font-medium">Enseignant</p>
        <p
          className={`flex min-h-10 items-center rounded-lg border bg-[var(--color-bg)] px-3 ${
            teacherError ? 'border-[var(--color-danger)]' : 'border-[var(--color-border)]'
          }`}
        >
          {subject?.teacher_name ?? 'Celui de la matière'}
        </p>
        {teacherError && (
          <p role="alert" className="mt-1 text-[var(--color-danger)]">
            {teacherError}
          </p>
        )}
      </div>
      <SelectField
        label="Salle"
        value={room}
        error={roomError}
        onChange={(event) => setRoom(event.target.value)}
      >
        <option value="">Aucune salle</option>
        {rooms
          .filter((r) => r.is_active || r.id === room)
          .map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
      </SelectField>
      {error && <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-ruling)] pt-4">
        {entry && (
          <Button
            variant="ghost"
            className="mr-auto"
            disabled={isBusy}
            onClick={() => remove.mutate(entry.id, { onSuccess: onClose })}
          >
            Retirer ce cours
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Annuler
        </Button>
        <Button
          type="submit"
          isLoading={create.isPending || update.isPending}
          disabled={!subject || Boolean(teacherError || roomError) || isBusy}
        >
          {entry ? 'Enregistrer' : 'Ajouter'}
        </Button>
      </div>
    </SidePanel>
  )
}
