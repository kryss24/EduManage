import { Button, Modal } from '../components/ui'
import type { Logout } from './useLogout'

export function LogoutWarning({ logout }: { logout: Logout }) {
  return (
    <Modal
      isOpen={logout.pendingGrades !== null}
      onClose={logout.cancel}
      title="Notes pas encore envoyées"
    >
      <p className="text-sm">
        {(logout.pendingGrades ?? 0) > 1
          ? `${logout.pendingGrades} notes sont gardées sur cet appareil et seront effacées si vous vous déconnectez.`
          : 'Une note est gardée sur cet appareil et sera effacée si vous vous déconnectez.'}{' '}
        Retrouvez du réseau et synchronisez avant de partir.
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
