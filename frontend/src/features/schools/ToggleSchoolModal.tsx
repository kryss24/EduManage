import type { Dispatch, SetStateAction } from 'react'
import type { SchoolDto } from '../../api/types/schoolsUsers'
import { Modal, Button, Alert } from '../../components/ui'

interface ToggleSchoolModalProps {
  confirmToggleTarget: SchoolDto | null
  setConfirmToggleTarget: Dispatch<SetStateAction<SchoolDto | null>>
  toggling: boolean
  handleConfirmToggle: () => Promise<void>
  toggleError: string | null
}

export function ToggleSchoolModal({
  confirmToggleTarget,
  setConfirmToggleTarget,
  toggling,
  handleConfirmToggle,
  toggleError,
}: ToggleSchoolModalProps) {
  return (
    <Modal
      isOpen={Boolean(confirmToggleTarget)}
      onClose={() => setConfirmToggleTarget(null)}
      title={confirmToggleTarget?.is_active ? "Désactiver l'école" : "Activer l'école"}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => setConfirmToggleTarget(null)}>
            Annuler
          </Button>
          <Button
            type="button"
            variant={confirmToggleTarget?.is_active ? 'danger' : 'primary'}
            isLoading={toggling}
            onClick={handleConfirmToggle}
          >
            Confirmer
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {toggleError && <Alert variant="danger">{toggleError}</Alert>}
        {confirmToggleTarget?.is_active ? (
          <p className="text-[var(--color-text-muted)]">
            Voulez-vous désactiver <strong>{confirmToggleTarget.name}</strong> ? Tous les comptes
            utilisateurs rattachés à cet établissement perdront immédiatement l’accès à leur espace.
          </p>
        ) : (
          <p className="text-[var(--color-text-muted)]">
            Voulez-vous réactiver <strong>{confirmToggleTarget?.name}</strong> ? Les comptes actifs
            de cet établissement pourront de nouveau se connecter.
          </p>
        )}
      </div>
    </Modal>
  )
}
