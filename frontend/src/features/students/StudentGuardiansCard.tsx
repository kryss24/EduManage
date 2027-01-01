import type { UseMutationResult } from '@tanstack/react-query'
import { useState, type Dispatch, type SetStateAction } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { StudentDetailDto, StudentGuardianDto } from '../../api/types/students'
import { Button, Card, CardContent, CardHeader, CardTitle } from '../../components/ui'
import { NO_PARENT_SPACE } from '../invitations/guardianInvitation'
import { InviteGuardianModal } from '../invitations/InviteGuardianModal'
import { useParentAccountsAllowed } from '../settings/schoolSettingsHooks'
import { useStudentMutations } from './hooks'
import { StudentGuardianRow } from './StudentGuardianRow'
import type { GuardianForm } from './useGuardianForm'

interface StudentGuardiansCardProps {
  canWrite: boolean
  setGuardianError: Dispatch<SetStateAction<string | null>>
  setFeedback: Dispatch<SetStateAction<string | null>>
  guardianForm: GuardianForm
  student: StudentDetailDto
  detachGuardian: UseMutationResult<void, Error, { studentId: string; guardianId: string }, unknown>
  handleDetachGuardian: (guardianId: string) => Promise<void>
}

export function StudentGuardiansCard({
  canWrite,
  setGuardianError,
  setFeedback,
  guardianForm,
  student,
  detachGuardian,
  handleDetachGuardian,
}: StudentGuardiansCardProps) {
  const canInvite = useParentAccountsAllowed()
  const { updateGuardian } = useStudentMutations()
  const [withoutEmail, setWithoutEmail] = useState<StudentGuardianDto | null>(null)

  const invite = async (id: string, email?: string) => {
    const saved = await updateGuardian.mutateAsync({
      id,
      payload: { ...(email && { email }), create_account: true },
    })
    // L'offre a pu changer entre-temps : le serveur dit alors pourquoi rien n'est parti
    if (saved.warnings?.length) setGuardianError(saved.warnings.join(' '))
    else setFeedback(`Invitation envoyée à ${saved.email}.`)
  }

  const handleInvite = async (id: string) => {
    setGuardianError(null)
    setFeedback(null)
    try {
      await invite(id)
    } catch (err) {
      setGuardianError(getHumanErrorMessage(err))
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Parents / Tuteurs</CardTitle>
        {canWrite && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setGuardianError(null)
              guardianForm.setAttachOpen(true)
            }}
          >
            Rattacher un tuteur
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {student.guardians.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">Aucun tuteur rattaché.</p>
        ) : (
          <ul className="-my-3 divide-y divide-[var(--color-border)]">
            {student.guardians.map((g) => (
              <StudentGuardianRow
                key={g.guardian_id}
                guardian={g}
                canWrite={canWrite}
                canInvite={canInvite}
                isBusy={detachGuardian.isPending || updateGuardian.isPending}
                onInvite={() => void handleInvite(g.guardian_id)}
                onAddEmail={() => setWithoutEmail(g)}
                onDetach={() => void handleDetachGuardian(g.guardian_id)}
              />
            ))}
          </ul>
        )}
        {canWrite && !canInvite && (
          <p className="mt-4 text-xs text-[var(--color-text-muted)]">{NO_PARENT_SPACE}</p>
        )}
      </CardContent>
      <InviteGuardianModal
        guardian={withoutEmail}
        onClose={() => setWithoutEmail(null)}
        onInvite={invite}
      />
    </Card>
  )
}
