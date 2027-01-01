import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { StudentGuardianDto } from '../../api/types/students'
import { Button, Input, Modal } from '../../components/ui'

interface InviteGuardianModalProps {
  /** Tuteur sans adresse e-mail ; `null` : fenêtre fermée */
  guardian: StudentGuardianDto | null
  onClose: () => void
  onInvite: (id: string, email: string) => Promise<void>
}

function InviteGuardianForm({
  guardian,
  onClose,
  onInvite,
}: InviteGuardianModalProps & { guardian: StudentGuardianDto }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setIsSending(true)
    try {
      await onInvite(guardian.guardian_id, email.trim())
      onClose()
    } catch (err) {
      setError(getHumanErrorMessage(err))
      setIsSending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input
        label="Adresse e-mail"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={error ?? undefined}
        required
      />
      <p className="text-xs text-[var(--color-text-muted)]">
        L’adresse est ajoutée à sa fiche. Un e-mail partira pour choisir son mot de passe.
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" isLoading={isSending}>
          Inviter
        </Button>
      </div>
    </form>
  )
}

export function InviteGuardianModal({ guardian, onClose, onInvite }: InviteGuardianModalProps) {
  return (
    <Modal
      isOpen={guardian !== null}
      onClose={onClose}
      title={guardian ? `Inviter ${guardian.first_name} ${guardian.last_name}` : 'Inviter'}
    >
      {guardian && <InviteGuardianForm guardian={guardian} onClose={onClose} onInvite={onInvite} />}
    </Modal>
  )
}
