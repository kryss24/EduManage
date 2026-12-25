import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { SupportThreadDto } from '../../api/types/support'
import { Alert, Button } from '../../components/ui'
import { useSupportMutations } from './hooks'

interface SchoolReplyFormProps {
  thread: SupportThreadDto
  /** Garde la demande affichée, même si elle quitte la liste en cours. */
  onBeforeWrite: () => void
}

export function SchoolReplyForm({ thread, onBeforeWrite }: SchoolReplyFormProps) {
  const { send, resolve } = useSupportMutations('school')
  const [body, setBody] = useState('')
  const [resolved, setResolved] = useState(false)
  const error = send.error ?? resolve.error
  const schoolAgreed = thread.school_satisfied_at !== null
  const isBusy = send.isPending || resolve.isPending

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    onBeforeWrite()
    resolve.reset()
    send.mutate(
      { id: thread.id, payload: { body: body.trim(), resolved } },
      {
        onSuccess: () => {
          setBody('')
          setResolved(false)
        },
      },
    )
  }

  const handleResolve = () => {
    onBeforeWrite()
    send.reset()
    resolve.mutate(thread.id)
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3">
      {error && (
        <Alert variant="danger">
          {extractFieldErrors(error).body ?? getHumanErrorMessage(error)}
        </Alert>
      )}
      <div>
        <label
          htmlFor="support-reply"
          className="mb-1 block text-sm font-medium text-[var(--color-brand-navy)]"
        >
          Votre réponse
        </label>
        <textarea
          id="support-reply"
          rows={3}
          required
          maxLength={2000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={`Écrire une réponse à ${thread.parent_name}`}
          className="writing-lines w-full text-sm"
        />
      </div>
      <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={resolved}
          onChange={(event) => setResolved(event.target.checked)}
          className="h-4 w-4 accent-[var(--color-primary)]"
        />
        Pour l’école, c’est réglé
      </label>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button type="submit" isLoading={send.isPending} disabled={isBusy}>
          Envoyer
        </Button>
        {!schoolAgreed && (
          <button
            type="button"
            // Une réponse commencée serait perdue
            disabled={isBusy || body.trim() !== ''}
            onClick={handleResolve}
            className="text-action min-h-10 text-sm text-[var(--color-action)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Marquer comme réglé sans répondre
          </button>
        )}
      </div>
    </form>
  )
}
