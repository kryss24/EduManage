import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { TeacherSchoolRequestDto } from '../../api/types/teacherSchools'
import { Alert, Button } from '../../components/ui'
import { useAnswerTeacherSchoolMutation, useTeacherSchoolsQuery } from './hooks'

/** Écoles qui ont inscrit l'enseignant : aucune ne s'ouvre sans son accord. */
export function TeacherSchoolRequests() {
  const { data } = useTeacherSchoolsQuery()
  const answer = useAnswerTeacherSchoolMutation()
  const [done, setDone] = useState<string | null>(null)
  const requests = data?.requests ?? []

  const send = ({ id, school_name }: TeacherSchoolRequestDto, accept: boolean) =>
    answer.mutate(
      { id, accept },
      {
        onSuccess: () =>
          setDone(
            accept
              ? `Vous avez rejoint ${school_name}. Son registre est maintenant disponible.`
              : `La demande de ${school_name} est refusée.`,
          ),
      },
    )

  if (requests.length === 0 && !done && !answer.isError) return null

  return (
    <div className="mb-10 max-w-3xl space-y-3">
      {done && (
        <Alert variant="success" onClose={() => setDone(null)}>
          {done}
        </Alert>
      )}
      {answer.isError && <Alert variant="danger">{getHumanErrorMessage(answer.error)}</Alert>}
      {requests.map((request) => (
        <RequestSlip
          key={request.id}
          request={request}
          isPending={answer.isPending}
          onAnswer={(accept) => send(request, accept)}
        />
      ))}
    </div>
  )
}

function RequestSlip({
  request,
  isPending,
  onAnswer,
}: {
  request: TeacherSchoolRequestDto
  isPending: boolean
  onAnswer: (accept: boolean) => void
}) {
  const [refusing, setRefusing] = useState(false)
  return (
    <section
      aria-label={`Demande de ${request.school_name}`}
      className="flex flex-col justify-between gap-4 rounded-r-lg border border-l-4 border-[var(--color-border)] border-l-[var(--color-accent)] bg-[var(--color-surface)] p-5 shadow-sm sm:flex-row sm:items-center sm:p-6"
    >
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">Une nouvelle école vous attend</h2>
        <p className="mt-1 text-sm break-words text-[var(--color-text-muted)]">
          <strong className="text-[var(--color-text)]">{request.school_name}</strong> vous a inscrit
          comme enseignant.{' '}
          {refusing
            ? 'Si vous refusez, l’école devra refaire sa demande.'
            : 'Acceptez seulement si vous y travaillez.'}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-4">
        <Button
          type="button"
          variant={refusing ? 'danger' : 'primary'}
          className="min-h-11"
          isLoading={isPending}
          onClick={() => onAnswer(!refusing)}
        >
          {refusing ? 'Oui, refuser' : 'Accepter'}
        </Button>
        <button
          type="button"
          onClick={() => setRefusing(!refusing)}
          className="text-action min-h-11 text-sm text-[var(--color-text-muted)]"
        >
          {refusing ? 'Revenir' : 'Je n’y travaille pas'}
        </button>
      </div>
    </section>
  )
}
