import { useState } from 'react'
import { getHumanErrorMessage } from '../../api/errors'
import type { GradeGridDto } from '../../api/types/grades'
import { useAuth } from '../../auth/AuthContext'
import { Alert, Button, Modal } from '../../components/ui'
import { OfflineFilesError, waitForOfflineFiles } from '../../pwa/offlineFiles'
import { prepareGrid } from './sync'

export function PrepareOfflineButton({ grid }: { grid: GradeGridDto }) {
  const { user, school, permissions, spaces, posts } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [isPreparing, setIsPreparing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePrepare = async () => {
    if (!user || !permissions) return
    setIsPreparing(true)
    setError(null)
    try {
      await waitForOfflineFiles()
      await prepareGrid(grid, { user, school, permissions, spaces, posts })
      setIsOpen(false)
    } catch (err) {
      setError(
        err instanceof OfflineFilesError
          ? 'L’application n’a pas fini de se télécharger. Gardez le réseau et réessayez.'
          : err instanceof DOMException
            ? 'Cet appareil refuse de garder des données (navigation privée ou mémoire pleine).'
            : getHumanErrorMessage(err),
      )
    } finally {
      setIsPreparing(false)
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setIsOpen(true)}>
        Préparer hors connexion
      </Button>
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Préparer la saisie hors connexion"
      >
        <div className="space-y-4 text-sm">
          <p>
            Les noms, matricules et notes de cette grille seront gardés sur cet appareil. Vous
            pourrez saisir sans réseau ; l’envoi se fera au retour de la connexion.
          </p>
          <Alert variant="warning">
            Ces données ne sont pas chiffrées. Utilisez votre propre appareil, protégé par un code.
            Elles sont effacées après l’envoi, à la déconnexion et au plus tard dans 24 h, même si
            des notes n’ont pas été envoyées.
          </Alert>
          {error && <Alert variant="danger">{error}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setIsOpen(false)}>
              Annuler
            </Button>
            <Button isLoading={isPreparing} onClick={() => void handlePrepare()}>
              Garder cette grille
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}
