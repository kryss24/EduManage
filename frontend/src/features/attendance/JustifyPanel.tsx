import { useState } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { justifyAbsence } from '../../api/resources/attendance'
import type { AbsenceDto } from '../../api/types/attendance'
import { Alert, Button, Input } from '../../components/ui'
import { SidePanel } from '../timetable/SidePanel'
import { plural } from './format'
import { useAbsencesQuery, useAttendanceMutation } from './hooks'
import { ProofField, ReasonField } from './ReasonFields'

interface Props {
  absence: AbsenceDto
  onClose: (saved: boolean) => void
}

/** Motif écrit par la direction : accepté tout de suite. */
export function JustifyPanel({ absence, onClose }: Props) {
  const { student } = absence
  const save = useAttendanceMutation(justifyAbsence)
  const own = useAbsencesQuery({ student: student.id }).data
  const [start, setStart] = useState(absence.date)
  const [end, setEnd] = useState(absence.date)
  const [reason, setReason] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const errors = extractFieldErrors(save.error)
  const covered = own?.filter((row) => start <= row.date && row.date <= end) ?? []
  const absent = covered.filter((row) => row.status === 'ABSENT').length
  const isReversed = end < start

  const submit = () =>
    save.mutate(
      { student: student.id, start_date: start, end_date: end, reason: reason.trim(), proof },
      { onSuccess: () => onClose(true) },
    )
  return (
    <SidePanel
      title={absence.status === 'LATE' ? 'Justifier le retard' : 'Justifier l’absence'}
      subtitle={`${student.first_name} ${student.last_name}`}
      onSubmit={submit}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <Input
          type="date"
          label="Du"
          required
          value={start}
          error={errors.start_date}
          onChange={(event) => setStart(event.target.value)}
        />
        <Input
          type="date"
          label="Au"
          required
          value={end}
          error={isReversed ? 'La fin vient avant le début.' : errors.end_date}
          onChange={(event) => setEnd(event.target.value)}
        />
      </div>
      <ReasonField value={reason} error={errors.reason} onChange={setReason} />
      <ProofField file={proof} error={errors.proof} onChange={setProof} />
      {own && (
        <p aria-live="polite" className="text-sm font-medium">
          {plural(absent, 'absence')} et {plural(covered.length - absent, 'retard')} à ces dates.
        </p>
      )}
      {save.isError && Object.keys(errors).length === 0 && (
        <Alert variant="danger">{getHumanErrorMessage(save.error)}</Alert>
      )}
      <div className="space-y-2">
        <Button
          type="submit"
          className="w-full"
          disabled={!reason.trim() || isReversed || !start || !end}
          isLoading={save.isPending}
        >
          Enregistrer
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => onClose(false)}>
          Annuler
        </Button>
      </div>
    </SidePanel>
  )
}
