import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { TeacherDto } from '../../api/types/teachersSubjects'
import { Alert, Badge, Button } from '../../components/ui'
import { useTeacherMutations } from './hooks'

/** L'enseignant a-t-il un compte ? Sinon, la direction l'invite d'ici. */
export function TeacherAccountRow({ teacher }: { teacher: TeacherDto }) {
  const { updateTeacher } = useTeacherMutations()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const hasAccount = teacher.user !== null

  const handleInvite = () =>
    updateTeacher.mutate(
      { id: teacher.id, payload: { create_account: true } },
      { onSuccess: (saved) => setSentTo(saved.email) },
    )

  return (
    <div className="border-t border-[var(--color-border)] pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[var(--color-text-muted)]">Accès à l’application</span>
        <span className="flex items-center gap-2">
          {teacher.account_is_active === false ? (
            <Badge variant="neutral">Accès coupé</Badge>
          ) : (
            <Badge variant={hasAccount ? 'success' : 'neutral'}>
              {hasAccount ? 'A un compte' : 'Pas de compte'}
            </Badge>
          )}
          {!hasAccount && teacher.is_active && (
            <Button
              type="button"
              size="sm"
              onClick={handleInvite}
              isLoading={updateTeacher.isPending}
            >
              Inviter
            </Button>
          )}
        </span>
      </div>
      {sentTo && (
        <Alert variant="success" className="mt-2">
          Invitation envoyée à {sentTo}.
        </Alert>
      )}
      {updateTeacher.isError && (
        <Alert variant="danger" className="mt-2">
          {getHumanErrorMessage(updateTeacher.error)}
        </Alert>
      )}
    </div>
  )
}
