import type { StudentGuardianDto } from '../../api/types/students'
import { Badge, Button } from '../../components/ui'
import { RELATIONSHIP_LABELS } from '../../utils/formatters'

interface StudentGuardianRowProps {
  guardian: StudentGuardianDto
  canWrite: boolean
  canInvite: boolean
  isBusy: boolean
  onInvite: () => void
  onAddEmail: () => void
  onDetach: () => void
}

export function StudentGuardianRow({
  guardian,
  canWrite,
  canInvite,
  isBusy,
  onInvite,
  onAddEmail,
  onDetach,
}: StudentGuardianRowProps) {
  const name = `${guardian.first_name} ${guardian.last_name}`.trim()
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
      <div className="grid min-w-0 flex-1 basis-80 grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-[3fr_2fr_3fr_4fr] sm:items-center">
        <span className="font-semibold text-[var(--color-text)]">{name}</span>
        <span className="text-[var(--color-text-muted)]">
          {RELATIONSHIP_LABELS[guardian.relationship] ?? 'Tuteur'}
        </span>
        <span className="text-[var(--color-text)]">{guardian.phone}</span>
        {guardian.email ? (
          <span className="break-words text-[var(--color-text)]">{guardian.email}</span>
        ) : (
          <span className="italic text-[var(--color-text-muted)]">sans e-mail</span>
        )}
      </div>
      {canWrite && (
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:justify-end xl:w-96">
          <Badge variant={guardian.has_account ? 'success' : 'neutral'}>
            {guardian.has_account ? 'A un compte' : 'Pas de compte'}
          </Badge>
          {canInvite && !guardian.has_account && guardian.email && (
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={onInvite}
              aria-label={`Inviter ${name}`}
            >
              Inviter
            </Button>
          )}
          {canInvite && !guardian.has_account && !guardian.email && (
            <button
              type="button"
              onClick={onAddEmail}
              className="min-h-8 font-medium text-[var(--color-primary)] hover:underline"
            >
              Ajouter un e-mail pour l’inviter
            </button>
          )}
          <Button type="button" size="sm" variant="ghost" disabled={isBusy} onClick={onDetach}>
            Détacher
          </Button>
        </div>
      )}
    </li>
  )
}
