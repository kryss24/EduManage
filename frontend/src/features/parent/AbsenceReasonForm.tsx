import { useState } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { Alert, Button } from '../../components/ui'
import { dayAndMonth } from '../../utils/week'
import { ProofField, ReasonField } from '../attendance/ReasonFields'
import { useSendAbsenceReasonMutation } from './hooks'

interface Props {
  student: string
  date: string
  onClose: (sent: boolean) => void
}

/** Motif proposé pour un jour d'absence. */
export function AbsenceReasonForm({ student, date, onClose }: Props) {
  const send = useSendAbsenceReasonMutation()
  const [reason, setReason] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const errors = extractFieldErrors(send.error)
  return (
    <form
      aria-label={`Motif de l’absence du ${dayAndMonth(date)}`}
      onSubmit={(event) => {
        event.preventDefault()
        send.mutate(
          { student, start_date: date, end_date: date, reason: reason.trim(), proof },
          { onSuccess: () => onClose(true) },
        )
      }}
      className="space-y-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3"
    >
      <ReasonField value={reason} error={errors.reason} onChange={setReason} />
      <ProofField file={proof} error={errors.proof} onChange={setProof} />
      <p className="text-[var(--color-text-muted)]">L’école accepte ou refuse le motif.</p>
      {send.isError && !errors.reason && !errors.proof && (
        <Alert variant="danger">{getHumanErrorMessage(send.error)}</Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!reason.trim()} isLoading={send.isPending}>
          Envoyer
        </Button>
        <Button variant="secondary" onClick={() => onClose(false)}>
          Annuler
        </Button>
      </div>
    </form>
  )
}
