import { useId, useState } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import { cancelCorrection, correctHour, decideHours } from '../../api/resources/payroll'
import type { HourDecisionInput, HourDto } from '../../api/types/payroll'
import { Alert, Button } from '../../components/ui'
import { hoursShort } from '../../utils/hours'
import { arrivalText, dayText, STATUS_LABELS } from './format'
import { usePayrollMutation } from './hooks'
import { ReasonField } from './ReasonField'

interface Props {
  hour: HourDto
  canDecide: boolean
  onDone: (message: string) => void
}

/** Un cours : ce qui a été noté, et la décision de la direction. */
export function HourPanel({ hour, canDecide, onDone }: Props) {
  const id = useId()
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 xl:sticky xl:top-4"
    >
      <div>
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {hour.subject_name}, {hour.classroom_name}
        </h2>
        <div className="mt-2 space-y-1 text-sm text-[var(--color-text-muted)]">
          <p>
            {dayText(hour.date)}, {hour.start_time} - {hour.end_time}
            {hour.room_name && `, ${hour.room_name}`}
          </p>
          <p>{arrivalText(hour)}</p>
          <p>{hour.roll_call_at ? `Appel terminé à ${hour.roll_call_at}.` : 'Appel non fait.'}</p>
        </div>
      </div>
      <StatusLines hour={hour} />
      {canDecide &&
        (hour.is_paid ? (
          <Correction hour={hour} onDone={onDone} />
        ) : (
          <Decision hour={hour} onDone={onDone} />
        ))}
      <Button variant="ghost" size="sm" onClick={() => onDone('')}>
        Fermer
      </Button>
    </section>
  )
}

function StatusLines({ hour }: { hour: HourDto }) {
  const { status, cause_label, decided_by, reason, is_paid, correction } = hour
  const lines = [
    status === 'NOT_COUNTED' && `Non compté : ${cause_label}`,
    decided_by && `${STATUS_LABELS[status]} par ${decided_by}.`,
    reason && `Motif : ${reason}`,
    is_paid && status === 'VALIDATED' && 'Ce cours est payé.',
    is_paid && status !== 'VALIDATED' && 'Le salaire de ce mois a été versé sans ce cours.',
    correction &&
      `${hoursShort(Math.abs(correction.minutes))} ${
        correction.minutes < 0 ? 'à retirer du' : 'à ajouter au'
      } prochain salaire. Motif : ${correction.reason}`,
    correction?.is_paid && 'Cette correction est réglée.',
  ].filter(Boolean)
  if (lines.length === 0) return null
  return (
    <div className="space-y-1 text-sm">
      {lines.map((line) => (
        <p key={String(line)}>{line}</p>
      ))}
    </div>
  )
}

const DONE: Record<HourDecisionInput['status'], string> = {
  VALIDATED: 'Cours validé.',
  REJECTED: 'Cours rejeté.',
  PENDING: 'Décision retirée.',
}

type ActionProps = Omit<Props, 'canDecide'>

function Decision({ hour, onDone }: ActionProps) {
  const decide = usePayrollMutation(decideHours)
  const [reason, setReason] = useState('')
  const [isMissing, setIsMissing] = useState(false)
  const isDecided = hour.status === 'VALIDATED' || hour.status === 'REJECTED'
  const send = (status: HourDecisionInput['status']) => {
    if (status === 'REJECTED' && !reason.trim()) return setIsMissing(true)
    decide.mutate(
      { hours: [hour.id], status, reason: status === 'REJECTED' ? reason.trim() : '' },
      { onSuccess: () => onDone(DONE[status]) },
    )
  }
  return (
    <>
      {decide.isError && <Alert variant="danger">{getHumanErrorMessage(decide.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        {hour.status !== 'VALIDATED' && (
          <Button disabled={decide.isPending} onClick={() => send('VALIDATED')}>
            Valider
          </Button>
        )}
        {hour.status !== 'REJECTED' && (
          <Button variant="secondary" disabled={decide.isPending} onClick={() => send('REJECTED')}>
            Rejeter
          </Button>
        )}
        {isDecided && (
          <Button variant="secondary" disabled={decide.isPending} onClick={() => send('PENDING')}>
            Retirer la décision
          </Button>
        )}
      </div>
      {hour.status !== 'REJECTED' && (
        <ReasonField
          label="Motif du rejet"
          hint="L’enseignant lira ce motif."
          value={reason}
          error={isMissing ? 'Indiquez le motif du rejet.' : undefined}
          onChange={(text) => {
            setReason(text)
            setIsMissing(false)
          }}
        />
      )}
    </>
  )
}

/** Cours d'un mois déjà payé : l'erreur passe sur le prochain salaire. */
function Correction({ hour, onDone }: ActionProps) {
  const correct = usePayrollMutation(correctHour)
  const cancel = usePayrollMutation(cancelCorrection)
  const [reason, setReason] = useState('')
  const wasPaid = hour.status === 'VALIDATED'
  const error = correct.error ?? cancel.error
  const fieldError = extractFieldErrors(correct.error).reason
  if (hour.correction) {
    if (hour.correction.is_paid) return null
    return (
      <>
        {error && <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>}
        <Button
          variant="secondary"
          isLoading={cancel.isPending}
          onClick={() => cancel.mutate(hour.id, { onSuccess: () => onDone('Correction retirée.') })}
        >
          Retirer la correction
        </Button>
      </>
    )
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        correct.mutate(
          { hour: hour.id, reason: reason.trim() },
          { onSuccess: () => onDone('Correction notée pour le prochain salaire.') },
        )
      }}
    >
      {error && !fieldError && <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>}
      <ReasonField
        label="Motif de la correction"
        hint="L’enseignant lira ce motif."
        value={reason}
        error={fieldError}
        onChange={setReason}
      />
      <Button type="submit" isLoading={correct.isPending} disabled={!reason.trim()}>
        {wasPaid ? 'Retirer du prochain salaire' : 'Ajouter au prochain salaire'}
      </Button>
    </form>
  )
}
