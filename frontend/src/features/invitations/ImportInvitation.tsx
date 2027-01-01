import { useState } from 'react'
import { Alert, Button } from '../../components/ui'
import { runBatchImport, type ImportRowOutcome } from '../../utils/excel/batchImport'

export interface Invitee {
  id: string
  name: string
}

interface ImportInvitationProps {
  /** « parent » ou « enseignant » */
  noun: string
  invitees: Invitee[]
  withoutEmail?: number
  invite: (id: string) => Promise<unknown>
  onInvited: () => void
  onClose: () => void
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

function explanation(count: number, noun: string) {
  return count > 1
    ? `${count} ${noun}s ont une adresse e-mail et pas encore de compte. Chacun recevra un e-mail pour choisir son mot de passe.`
    : `1 ${noun} a une adresse e-mail et pas encore de compte. Un e-mail lui permettra de choisir son mot de passe.`
}

/** Fin d'un import : rien ne part sans ce choix. */
export function ImportInvitation({
  noun,
  invitees,
  withoutEmail = 0,
  invite,
  onInvited,
  onClose,
}: ImportInvitationProps) {
  const [isSending, setIsSending] = useState(false)
  const [outcomes, setOutcomes] = useState<ImportRowOutcome[] | null>(null)

  const handleInvite = async () => {
    setIsSending(true)
    const rows = invitees.map(({ id, name }, index) => ({
      rowNumber: index + 1,
      summary: name,
      payload: id,
    }))
    setOutcomes(await runBatchImport(rows, invite))
    setIsSending(false)
    onInvited()
  }

  if (outcomes) {
    const failed = outcomes.filter((o) => o.status === 'error')
    const sent = outcomes.length - failed.length
    return (
      <div className="space-y-4 border-t border-[var(--color-border)] pt-4" role="status">
        {sent > 0 && (
          <Alert variant="success">
            {sent > 1 ? `${sent} invitations envoyées.` : '1 invitation envoyée.'}
          </Alert>
        )}
        {failed.length > 0 && (
          <Alert
            variant="danger"
            title={`${plural(failed.length, noun)} sans invitation : vous pourrez réessayer depuis la fiche.`}
          >
            <ul className="max-h-40 overflow-auto">
              {failed.map((o) => (
                <li key={o.rowNumber}>
                  {o.summary} : {o.message}
                </li>
              ))}
            </ul>
          </Alert>
        )}
        <div className="flex justify-end">
          <Button type="button" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 border-t border-[var(--color-border)] pt-4">
      <h3 className="text-sm font-semibold text-[var(--color-text)]">
        Inviter les {noun}s maintenant ?
      </h3>
      <p className="text-sm text-[var(--color-text)]">{explanation(invitees.length, noun)}</p>
      {withoutEmail > 0 && (
        <p className="text-xs text-[var(--color-text-muted)]">
          {plural(withoutEmail, noun)}
          {withoutEmail > 1
            ? ' n’ont pas d’adresse e-mail : vous pourrez les inviter'
            : ' n’a pas d’adresse e-mail : vous pourrez l’inviter'}{' '}
          plus tard depuis la fiche de l’élève.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={isSending}>
          Plus tard
        </Button>
        <Button type="button" onClick={() => void handleInvite()} isLoading={isSending}>
          {invitees.length > 1 ? `Inviter les ${invitees.length} ${noun}s` : `Inviter 1 ${noun}`}
        </Button>
      </div>
    </div>
  )
}
