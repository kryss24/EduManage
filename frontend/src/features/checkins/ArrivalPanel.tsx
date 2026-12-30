import { useId, useState } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { noteArrival } from '../../api/resources/checkIns'
import type { ArrivalStatus, ShiftDto } from '../../api/types/checkIns'
import { Alert, Button } from '../../components/ui'
import { ReasonField } from '../attendance/ReasonFields'
import { SidePanel } from '../timetable/SidePanel'
import { shiftText } from './format'
import { useCheckInsMutation } from './hooks'

const CHOICES: [ArrivalStatus, string][] = [
  ['PRESENT', 'Présent'],
  ['ABSENT', 'Absent'],
]

interface Props {
  shift: ShiftDto
  onSaved: () => void
  onClose: () => void
}

export function ArrivalPanel({ shift, onSaved, onClose }: Props) {
  const id = useId()
  const save = useCheckInsMutation(noteArrival)
  const [status, setStatus] = useState<ArrivalStatus>(
    shift.state === 'ABSENT' ? 'ABSENT' : 'PRESENT',
  )
  const [time, setTime] = useState(shift.arrived_at ?? shift.start_time)
  const [reason, setReason] = useState('')
  const errors = extractFieldErrors(save.error)
  const isPresent = status === 'PRESENT'
  const now = `${shiftText(shift)}${shift.arrived_at ? `, arrivée à ${shift.arrived_at}` : ''}`
  const submit = () =>
    save.mutate(
      {
        teacher: shift.teacher.id,
        date: shift.date,
        start_time: shift.start_time,
        status,
        ...(isPresent && { arrived_at: time }),
        reason: reason.trim(),
      },
      { onSuccess: onSaved },
    )
  return (
    <SidePanel
      title={`Arrivée de ${shift.teacher.name}`}
      subtitle={`Attendu à ${[shift.start_time, shift.expected_room].filter(Boolean).join(', ')}. ${now}.`}
      onSubmit={submit}
    >
      <div>
        <p id={`${id}-status`} className="mb-1 text-sm font-medium">
          Statut
        </p>
        <div
          role="group"
          aria-labelledby={`${id}-status`}
          className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-1"
        >
          {CHOICES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => setStatus(value)}
              className={`min-h-10 cursor-pointer rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
                status === value ? 'bg-[var(--color-primary)] text-white' : ''
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {isPresent && (
        <div>
          <label htmlFor={`${id}-time`} className="mb-1 block text-sm font-medium">
            Arrivée à
          </label>
          <input
            id={`${id}-time`}
            type="time"
            required
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={errors.arrived_at ? true : undefined}
            aria-describedby={errors.arrived_at ? `${id}-time-error` : undefined}
            className="min-h-10 w-full rounded-lg border border-[var(--color-border)] bg-white px-3 text-sm aria-invalid:border-[var(--color-danger)]"
          />
          {errors.arrived_at && (
            <p
              id={`${id}-time-error`}
              role="alert"
              className="mt-1 text-sm text-[var(--color-danger)]"
            >
              {errors.arrived_at}
            </p>
          )}
        </div>
      )}
      <ReasonField label="Motif *" value={reason} error={errors.reason} onChange={setReason} />
      {save.isError && !errors.arrived_at && !errors.reason && (
        <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={!reason.trim() || (isPresent && !time)}
          isLoading={save.isPending}
        >
          Enregistrer
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Annuler
        </Button>
      </div>
    </SidePanel>
  )
}
