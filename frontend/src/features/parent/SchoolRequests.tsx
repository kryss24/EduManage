import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { ParentSchoolRequestDto } from '../../api/types/parent'
import { Alert, Button } from '../../components/ui'
import { useAnswerSchoolRequestMutation, useParentSchoolsQuery } from './hooks'

/** Demandes de rattachement : rien n'est relié sans l'accord du parent. */
export function SchoolRequests() {
  const { data } = useParentSchoolsQuery()
  const answer = useAnswerSchoolRequestMutation()
  const [done, setDone] = useState<string | null>(null)
  const requests = data?.requests ?? []

  if (requests.length === 0 && !done) return null

  return (
    <div className="mb-5 space-y-3">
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
          onAnswer={(accept) =>
            answer.mutate(
              { id: request.id, accept },
              {
                onSuccess: () =>
                  setDone(
                    accept
                      ? `${request.school_name} est maintenant reliée à votre compte.`
                      : `La demande de ${request.school_name} est refusée.`,
                  ),
              },
            )
          }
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
  request: ParentSchoolRequestDto
  isPending: boolean
  onAnswer: (accept: boolean) => void
}) {
  const [refusing, setRefusing] = useState(false)
  const names = new Intl.ListFormat('fr').format(request.student_names)
  const several = request.student_names.length > 1

  return (
    <section
      aria-label={`Demande de ${request.school_name}`}
      className="rounded-lg border border-l-4 border-[var(--color-border)] border-l-[var(--color-accent)] bg-[var(--color-surface)] p-3.5 shadow-sm"
    >
      <h2 className="text-base font-bold">Une école veut vous relier à un élève</h2>
      <p className="mt-1 text-sm break-words">
        {request.school_name} vous a indiqué comme parent de <strong>{names}</strong>
      </p>
      <p className="mt-1 text-sm text-[var(--color-text-muted)]">
        {refusing
          ? 'Si vous refusez, l’école devra refaire sa demande.'
          : `Confirmez seulement si vous connaissez ${several ? 'ces enfants' : 'cet enfant'}.`}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {refusing ? (
          <>
            <Button
              type="button"
              variant="danger"
              className="min-h-11"
              isLoading={isPending}
              onClick={() => onAnswer(false)}
            >
              Oui, refuser
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              onClick={() => setRefusing(false)}
            >
              Revenir
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              className="min-h-11"
              isLoading={isPending}
              onClick={() => onAnswer(true)}
            >
              Confirmer
            </Button>
            <button
              type="button"
              onClick={() => setRefusing(true)}
              className="text-action min-h-11 text-sm text-[var(--color-action)]"
            >
              {several ? 'Ce ne sont pas mes enfants' : 'Ce n’est pas mon enfant'}
            </button>
          </>
        )}
      </div>
    </section>
  )
}
