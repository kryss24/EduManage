import type { Dispatch, SetStateAction } from 'react'
import type { SchoolUserDto } from '../../api/types/schoolsUsers'
import { Modal, Button, Alert } from '../../components/ui'

interface ToggleUserModalProps {
  toggleTarget: SchoolUserDto | null
  setToggleTarget: Dispatch<SetStateAction<SchoolUserDto | null>>
  toggling: boolean
  handleConfirmToggle: () => Promise<void>
  toggleError: string | null
}

export function ToggleUserModal({
  toggleTarget,
  setToggleTarget,
  toggling,
  handleConfirmToggle,
  toggleError,
}: ToggleUserModalProps) {
  return (
    <Modal
      isOpen={Boolean(toggleTarget)}
      onClose={() => setToggleTarget(null)}
      title={toggleTarget?.is_active ? "Désactiver l'utilisateur" : "Activer l'utilisateur"}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => setToggleTarget(null)}>
            Annuler
          </Button>
          <Button
            type="button"
            variant={toggleTarget?.is_active ? 'danger' : 'primary'}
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
        <p className="text-[var(--color-text-muted)]">
          {toggleTarget?.is_active
            ? `Voulez-vous désactiver le compte de ${toggleTarget.first_name} ${toggleTarget.last_name} ?`
            : `Voulez-vous réactiver le compte de ${toggleTarget?.first_name} ${toggleTarget?.last_name} ?`}
        </p>
      </div>
    </Modal>
  )
}
