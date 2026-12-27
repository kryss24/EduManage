import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { countPending } from '../features/offline/db'
import { useIsOnline, useOfflineGrids } from '../features/offline/useOfflineGrids'

export function OfflineBanner() {
  const { user } = useAuth()
  const isOnline = useIsOnline()
  const grids = useOfflineGrids()
  const pending = grids.reduce((sum, grid) => sum + countPending(grid), 0)
  const conflicts = grids.reduce((sum, grid) => sum + grid.conflicts.length, 0)

  return (
    <div role="status">
      {(!isOnline || pending > 0) && (
        <p className="border-b border-[var(--color-accent)] bg-orange-50 px-4 py-2 text-center text-sm text-[var(--color-text)]">
          {!isOnline && <strong>Hors connexion. </strong>}
          {conflicts > 0
            ? `${conflicts} note${conflicts > 1 ? 's' : ''} à départager. `
            : pending > 0
              ? `${pending} note${pending > 1 ? 's' : ''} en attente d’envoi. `
              : grids.length === 0 &&
                'Gardez cette page ouverte et enregistrez au retour du réseau.'}
          {/* Les grilles sont dans l'espace enseignant */}
          {grids.length > 0 && user?.role !== 'PARENT' && (
            <Link to="/grades/offline" className="font-semibold underline">
              Voir mes grilles
            </Link>
          )}
        </p>
      )}
    </div>
  )
}
