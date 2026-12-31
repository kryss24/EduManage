import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { usePending } from '../features/offline/pending'
import { useOfflineWeek } from '../features/offline/useOfflineAttendance'
import { useIsOnline, useOfflineGrids } from '../features/offline/useOfflineGrids'

const STRIP =
  'border-b border-[var(--color-accent)] bg-orange-50 px-4 py-2 text-center text-sm text-[var(--color-text)]'
/** Pages qui marchent sans réseau une fois la semaine gardée */
const KEPT_PAGES = ['/my-lessons', '/roll-call', '/check-in']

export function OfflineBanner() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const isOnline = useIsOnline()
  const grids = useOfflineGrids()
  const pending = usePending()
  const hasWeek = Boolean(useOfflineWeek())
  const conflicts = grids.reduce((sum, grid) => sum + grid.conflicts.length, 0)

  if (!isOnline && hasWeek && KEPT_PAGES.includes(pathname)) {
    return (
      <div role="status">
        <p className={STRIP}>
          <strong>Pas de réseau.</strong> Vous pouvez continuer : tout sera envoyé au retour du
          réseau.
        </p>
      </div>
    )
  }
  return (
    <div role="status">
      {(!isOnline || pending.grades > 0) && (
        <p className={STRIP}>
          {!isOnline && <strong>Hors connexion. </strong>}
          {conflicts > 0
            ? `${conflicts} note${conflicts > 1 ? 's' : ''} à départager. `
            : pending.grades > 0
              ? `${pending.grades} note${pending.grades > 1 ? 's' : ''} en attente d’envoi. `
              : grids.length === 0 &&
                (hasWeek
                  ? 'L’appel et le pointage marchent encore. '
                  : 'Gardez cette page ouverte et enregistrez au retour du réseau.')}
          {/* Les grilles sont dans l'espace enseignant */}
          {grids.length > 0 && user?.role !== 'PARENT' && (
            <Link to="/grades/offline" className="font-semibold underline">
              Voir mes grilles
            </Link>
          )}
          {!isOnline && hasWeek && grids.length === 0 && (
            <Link to="/my-lessons" className="font-semibold underline">
              Mes cours
            </Link>
          )}
        </p>
      )}
    </div>
  )
}
