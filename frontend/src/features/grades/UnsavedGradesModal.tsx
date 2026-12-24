import type { Dispatch, SetStateAction } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { Modal, Button } from '../../components/ui'

interface UnsavedGradesModalProps {
  pendingAction: { type: 'back' } | { type: 'sequence'; sequenceId: string } | null
  setPendingAction: Dispatch<
    SetStateAction<{ type: 'back' } | { type: 'sequence'; sequenceId: string } | null>
  >
  dirtyCount: number
  navigate: NavigateFunction
  executeSequenceChange: (nextSequenceId: string) => void
}

export function UnsavedGradesModal({
  pendingAction,
  setPendingAction,
  dirtyCount,
  navigate,
  executeSequenceChange,
}: UnsavedGradesModalProps) {
  return (
    <Modal
      isOpen={pendingAction !== null}
      onClose={() => setPendingAction(null)}
      title="Modifications non enregistrées"
    >
      <div className="space-y-4">
        <p className="text-sm text-[var(--color-text)]">
          Vous avez {dirtyCount} modification{dirtyCount > 1 ? 's' : ''} non enregistrée
          {dirtyCount > 1 ? 's' : ''}. Souhaitez-vous vraiment quitter sans enregistrer ?
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setPendingAction(null)}>
            Rester sur la grille
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              const action = pendingAction
              setPendingAction(null)
              if (action?.type === 'back') {
                navigate('/grades')
              } else if (action?.type === 'sequence') {
                executeSequenceChange(action.sequenceId)
              }
            }}
          >
            Quitter sans enregistrer
          </Button>
        </div>
      </div>
    </Modal>
  )
}
