import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { getHumanErrorMessage } from '../../api/errors'
import { closeFinding, reopenFinding } from '../../api/resources/checks'
import type { FindingDto } from '../../api/types/checks'
import { Alert, Button } from '../../components/ui'
import { dayAndMonth, toIsoDate } from '../../utils/week'
import { rollCallPath } from '../attendance/format'
import { useAttendanceMutation } from '../attendance/hooks'
import { useFindingQuery } from './hooks'

interface Props {
  finding: FindingDto
  /** Avec un message quand le constat vient de changer de liste */
  onClose: (saved?: string) => void
}

export function FindingPanel({ finding, onClose }: Props) {
  const id = useId()
  const details = useFindingQuery(finding.id)
  const close = useAttendanceMutation(closeFinding)
  const reopen = useAttendanceMutation(reopenFinding)
  const [comment, setComment] = useState('')
  const isClosed = finding.closed_at !== null
  const error = close.error ?? reopen.error ?? details.error
  return (
    <form
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault()
        close.mutate(
          { id: finding.id, comment: comment.trim() },
          { onSuccess: () => onClose('Constat marqué comme traité.') },
        )
      }}
      className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 xl:sticky xl:top-4"
    >
      <div>
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title(finding)}
        </h2>
        {details.data?.lines.map((line) => (
          <p key={line} className="mt-1 text-sm text-[var(--color-text-muted)]">
            {line}
          </p>
        ))}
      </div>
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        {linksOf(finding).map(([label, to]) => (
          <Link key={to} to={to} className="text-action text-sm text-[var(--color-primary)]">
            {label}
          </Link>
        ))}
      </p>
      {error && <Alert variant="danger">{getHumanErrorMessage(error)}</Alert>}
      {isClosed ? (
        <Closed
          finding={finding}
          isLoading={reopen.isPending}
          onReopen={() =>
            reopen.mutate(
              { id: finding.id },
              { onSuccess: () => onClose('Constat remis à traiter.') },
            )
          }
          onClose={() => onClose()}
        />
      ) : (
        <>
          <div>
            <label htmlFor={`${id}-comment`} className="mb-1 block text-sm font-medium">
              Commentaire (facultatif)
            </label>
            <textarea
              id={`${id}-comment`}
              rows={3}
              maxLength={300}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={close.isPending}>
              Marquer comme traité
            </Button>
            <Button variant="secondary" onClick={() => onClose()}>
              Annuler
            </Button>
          </div>
        </>
      )}
    </form>
  )
}

interface ClosedProps {
  finding: FindingDto
  isLoading: boolean
  onReopen: () => void
  onClose: () => void
}

function Closed({ finding, isLoading, onReopen, onClose }: ClosedProps) {
  const day = dayAndMonth(toIsoDate(new Date(finding.closed_at!)))
  return (
    <>
      <div className="text-sm">
        <p>
          {finding.closed_by
            ? `Traité le ${day} par ${finding.closed_by}.`
            : `Réglé le ${day}, sans action de votre part.`}
        </p>
        {finding.comment && <p className="mt-1">Commentaire : {finding.comment}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {finding.closed_by && (
          <Button variant="secondary" isLoading={isLoading} onClick={onReopen}>
            Remettre à traiter
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </>
  )
}

/** « Mballa Pierre, présent le matin, absent l'après-midi » */
function title({ label, who, classroom_name }: FindingDto): string {
  const subject = who || classroom_name
  return subject ? `${subject}, ${label[0]!.toLowerCase()}${label.slice(1)}` : label
}

/** Où corriger ce qui a été constaté. */
function linksOf(finding: FindingDto): [string, string][] {
  const { kind, day, time, classroom, student, teacher } = finding
  const tab = (name: string) => `/attendance?${new URLSearchParams({ tab: name, date: day })}`
  const pupil: [string, string][] = student ? [['Voir l’élève', `/students/${student}`]] : []
  switch (kind) {
    case 'LEFT_DURING_DAY':
      return [...pupil, ['Corriger l’appel', tab('roll-calls')]]
    case 'REPEATED_ABSENCES':
      return pupil
    case 'MISSING_ROLL_CALL':
      return classroom && time
        ? [['Faire l’appel', rollCallPath({ classroom, date: day, start_time: time })]]
        : [['Voir les appels', tab('roll-calls')]]
    case 'PHONE_CLOCK':
      return teacher
        ? [['Voir son arrivée', tab('teachers')]]
        : [['Voir l’appel', tab('roll-calls')]]
    default:
      return [['Voir son arrivée', tab('teachers')]]
  }
}
