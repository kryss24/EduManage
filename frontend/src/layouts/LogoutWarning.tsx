import { Button, Modal } from '../components/ui'
import { pendingText } from '../features/offline/pending'
import type { Logout } from './useLogout'

export function LogoutWarning({ logout }: { logout: Logout }) {
  const pending = logout.pending ?? { grades: 0, records: 0 }
  const isOneGrade = pending.grades === 1 && !pending.records
  return (
    <Modal
      isOpen={logout.pending !== null}
      onClose={logout.cancel}
      title={pending.records ? 'Pas encore envoyé' : 'Notes pas encore envoyées'}
    >
      <p className="text-sm">
        {isOneGrade
          ? 'Une note est gardée sur cet appareil et sera effacée si vous vous déconnectez.'
          : `Gardés sur cet appareil et effacés si vous vous déconnectez : ${pendingText(pending)}.`}{' '}
        Retrouvez du réseau et attendez l’envoi avant de partir.
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={logout.cancel}>
          Rester connecté
        </Button>
        <Button variant="danger" onClick={() => void logout.confirm()}>
          Effacer et se déconnecter
        </Button>
      </div>
    </Modal>
  )
}
