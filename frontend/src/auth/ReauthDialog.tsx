import { useState, type FormEvent } from 'react'
import { getHumanErrorMessage } from '../api/errors'
import { Alert, Button, Input, Modal } from '../components/ui'
import { countPending } from '../features/offline/db'
import { useOfflineGrids } from '../features/offline/useOfflineGrids'
import { useAuth } from './AuthContext'

/** Session expirée : on se reconnecte par-dessus la page, sans perdre la saisie en cours. */
export function ReauthDialog() {
  const { reauthRequired, user, login, logout } = useAuth()
  if (!reauthRequired || !user) return null
  return <ReauthForm email={user.email} login={login} logout={logout} />
}

function ReauthForm({
  email,
  login,
  logout,
}: {
  email: string
  login: (email: string, password: string) => Promise<unknown>
  logout: () => Promise<void>
}) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const pending = useOfflineGrids().reduce((sum, grid) => sum + countPending(grid), 0)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await login(email, password)
    } catch (err) {
      setError(getHumanErrorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <Modal isOpen dismissible={false} onClose={() => undefined} title="Votre session a expiré">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        <p className="text-sm text-[var(--color-text-muted)]">
          Entrez votre mot de passe pour continuer. Ce que vous avez saisi sur cette page est
          conservé ; il faudra relancer l’enregistrement.
        </p>
        {error && <Alert variant="danger">{error}</Alert>}
        <p className="text-sm font-medium">{email}</p>
        <input type="hidden" name="username" autoComplete="username" value={email} />
        <Input
          label="Mot de passe"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {pending > 0 && (
          <Alert variant="warning">
            Changer de compte efface les notes gardées sur cet appareil et pas encore envoyées (
            {pending}).
          </Alert>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => void logout()}>
            Changer de compte
          </Button>
          <Button type="submit" isLoading={submitting}>
            Continuer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
