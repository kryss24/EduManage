import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import { decideJustification, proofUrl } from '../../api/resources/attendance'
import type { JustificationDto } from '../../api/types/attendance'
import { Alert, Button, EmptyState, Input } from '../../components/ui'
import { useProtectedImage } from '../../components/ui/useProtectedImage'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { clock, daysText } from './format'
import { useAttendanceMutation } from './hooks'
import { StatePill } from './StatePill'

/** Motifs proposés par les parents : ceux qui attendent une réponse d'abord. */
export function ReasonsTab({ query }: { query: UseQueryResult<JustificationDto[]> }) {
  if (query.isError) return <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
  if (!query.data) {
    return (
      <p role="status" className="text-sm text-[var(--color-text-muted)]">
        Chargement des motifs...
      </p>
    )
  }
  const sent = query.data.filter((reason) => reason.from_parent)
  const waiting = sent.filter((reason) => reason.status === 'PENDING')
  const answered = sent.filter((reason) => reason.status !== 'PENDING')
  return (
    <div className="max-w-3xl space-y-8">
      <section aria-labelledby="waiting-reasons">
        <h2 id="waiting-reasons" className="mb-2 text-lg font-semibold">
          À lire
        </h2>
        {waiting.length === 0 ? (
          <EmptyState title="Aucun motif n’attend de réponse" />
        ) : (
          <ReasonList reasons={waiting} />
        )}
      </section>
      {answered.length > 0 && (
        <section aria-labelledby="answered-reasons">
          <h2 id="answered-reasons" className="mb-2 text-lg font-semibold">
            Déjà répondus
          </h2>
          <ReasonList reasons={answered} />
        </section>
      )}
    </div>
  )
}

function ReasonList({ reasons }: { reasons: JustificationDto[] }) {
  return (
    <ul className="divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)]">
      {reasons.map((reason) => (
        // Une nouvelle décision referme la ligne
        <ReasonItem key={`${reason.id}-${reason.status}`} reason={reason} />
      ))}
    </ul>
  )
}

function ReasonItem({ reason }: { reason: JustificationDto }) {
  const isPending = reason.status === 'PENDING'
  const [isOpen, setIsOpen] = useState(isPending)
  const name = `${reason.student.first_name} ${reason.student.last_name}`
  return (
    <li className="space-y-2 py-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">
          {name}, {daysText(reason.start_date, reason.end_date)}
        </p>
        {!isPending && (
          <StatePill state={reason.status}>
            {reason.status === 'ACCEPTED' ? 'Accepté' : 'Refusé'}
          </StatePill>
        )}
      </div>
      <p>{reason.reason}</p>
      <p className="text-[var(--color-text-muted)]">
        Envoyé par {reason.created_by}, le {dayAndMonth(toIsoDate(new Date(reason.created_at)))} à{' '}
        {clock(reason.created_at)}
      </p>
      {reason.answer && <p>Votre réponse : {reason.answer}</p>}
      {reason.has_proof && <Proof id={reason.id} name={name} />}
      {isOpen ? (
        <Decision reason={reason} name={name} />
      ) : (
        <button
          type="button"
          aria-label={`Changer la décision, ${name}`}
          onClick={() => setIsOpen(true)}
          className="text-action text-sm text-[var(--color-primary)]"
        >
          Changer la décision
        </button>
      )}
    </li>
  )
}

function Decision({ reason, name }: { reason: JustificationDto; name: string }) {
  const decide = useAttendanceMutation(decideJustification)
  const [answer, setAnswer] = useState('')
  const send = (accepted: boolean) =>
    decide.mutate({ id: reason.id, accepted, answer: answer.trim() })
  return (
    <div className="space-y-3">
      <Input
        label="Réponse au parent (facultatif)"
        maxLength={200}
        value={answer}
        onChange={(event) => setAnswer(event.target.value)}
      />
      {decide.isError && <Alert variant="danger">{getHumanErrorMessage(decide.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        {reason.status !== 'ACCEPTED' && (
          <Button
            aria-label={`Accepter le motif, ${name}`}
            disabled={decide.isPending}
            onClick={() => send(true)}
          >
            Accepter
          </Button>
        )}
        {reason.status !== 'REFUSED' && (
          <Button
            variant="secondary"
            aria-label={`Refuser le motif, ${name}`}
            disabled={decide.isPending}
            onClick={() => send(false)}
          >
            Refuser
          </Button>
        )}
      </div>
    </div>
  )
}

/** La photo peut parler de santé : elle n'est chargée qu'à la demande. */
function Proof({ id, name }: { id: string; name: string }) {
  const [isShown, setIsShown] = useState(false)
  const image = useProtectedImage(isShown ? proofUrl(id) : null)
  return (
    <div>
      <button
        type="button"
        aria-expanded={isShown}
        onClick={() => setIsShown(!isShown)}
        className="text-action text-sm text-[var(--color-primary)]"
      >
        {isShown ? 'Masquer la pièce jointe' : 'Voir la pièce jointe'}
      </button>
      {isShown && image && (
        <img
          src={image}
          alt={`Pièce jointe pour ${name}`}
          className="mt-2 max-h-96 max-w-full rounded-lg border border-[var(--color-border)]"
        />
      )}
    </div>
  )
}
