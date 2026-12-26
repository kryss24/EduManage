import { useState, type FormEvent } from 'react'
import { extractFieldErrors, getHumanErrorMessage } from '../../api/errors'
import type { SupportThreadDto } from '../../api/types/support'
import { Alert, Button, StatusText } from '../../components/ui'
import { useSchoolSettingsQuery } from '../settings/schoolSettingsHooks'
import { useSupportMutations, useSupportThreadQuery } from '../support/hooks'
import { formatDay, parentStatus } from '../support/labels'
import { SupportAgreements, SupportMessages } from '../support/SupportExchange'
import { ParentSheet, SheetLoading, SheetTitle } from './ParentSheet'
import { SchoolLabel } from './SchoolLabel'
import { useParentSchools } from './schools'

function ContinueForm({ thread }: { thread: SupportThreadDto }) {
  const { send } = useSupportMutations('parent')
  const [body, setBody] = useState('')

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    send.mutate(
      { id: thread.id, payload: { body: body.trim(), resolved: false } },
      { onSuccess: () => setBody('') },
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 border-t border-[var(--color-ruling)] pt-4">
      <h2 className="text-sm font-medium">Vous avez encore une question ?</h2>
      {send.isError && (
        <Alert variant="danger" className="mt-2">
          {extractFieldErrors(send.error).body ?? getHumanErrorMessage(send.error)}
        </Alert>
      )}
      <label htmlFor="support-follow-up" className="mt-2 block text-sm">
        Votre message
      </label>
      <textarea
        id="support-follow-up"
        rows={3}
        required
        maxLength={2000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        className="writing-lines w-full text-base"
      />
      <Button
        type="submit"
        variant="secondary"
        className="mt-3 min-h-11 w-full"
        isLoading={send.isPending}
      >
        Continuer l’échange
      </Button>
    </form>
  )
}

function OpenRequest({ thread }: { thread: SupportThreadDto }) {
  const { hasSeveral } = useParentSchools()
  const { data: settings } = useSchoolSettingsQuery(thread.school)
  const canWrite = settings?.parents_can_write !== false
  const { resolve } = useSupportMutations('parent')
  const status = parentStatus(thread)

  return (
    <>
      {hasSeveral && thread.school && (
        <div className="mb-2">
          <SchoolLabel schoolId={thread.school} name={thread.school_name ?? ''} />
        </div>
      )}
      <SheetTitle
        note={
          <>
            {thread.student_name && `Pour ${thread.student_name} · `}
            ouverte le {formatDay(thread.created_at)}
          </>
        }
      >
        <span className="break-words">{thread.subject}</span>
      </SheetTitle>
      <p className="mt-1">
        <StatusText tone={status.tone}>{status.label}</StatusText>
      </p>
      <div className="mt-2 border-t border-[var(--color-ruling)]">
        <SupportMessages thread={thread} side="parent" />
      </div>
      <SupportAgreements thread={thread} side="parent" />
      {resolve.isError && (
        <Alert variant="danger" className="mt-4">
          {getHumanErrorMessage(resolve.error)}
        </Alert>
      )}
      {thread.status === 'RESOLVED' ? (
        <p className="mt-4 text-sm text-[var(--color-text-muted)]">
          Cette demande est réglée pour vous et pour l’école. Pour une autre question, écrivez une
          nouvelle demande.
        </p>
      ) : (
        <>
          {!thread.parent_satisfied_at && (
            <Button
              className="mt-5 min-h-11 w-full"
              isLoading={resolve.isPending}
              onClick={() => resolve.mutate(thread.id)}
            >
              C’est réglé pour moi
            </Button>
          )}
          {canWrite && <ContinueForm thread={thread} />}
        </>
      )}
    </>
  )
}

export function ParentSupportThread({
  requestId,
  onBack,
}: {
  requestId: string
  onBack: () => void
}) {
  const query = useSupportThreadQuery('parent', requestId)
  return (
    <ParentSheet margin>
      <button
        type="button"
        onClick={onBack}
        className="text-action min-h-10 text-sm text-[var(--color-action)]"
      >
        ← Mes demandes
      </button>
      {query.data ? (
        <OpenRequest key={query.data.id} thread={query.data} />
      ) : query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : (
        <SheetLoading>Chargement de la demande...</SheetLoading>
      )}
    </ParentSheet>
  )
}
