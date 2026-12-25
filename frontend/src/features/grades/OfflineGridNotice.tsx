import { Link } from 'react-router-dom'
import { formatDateTimeFr } from '../../utils/formatters'
import { countPending, type OfflineGrid } from '../offline/db'

export function OfflineGridNotice({ grid }: { grid: OfflineGrid }) {
  const pending = countPending(grid)
  return (
    <p className="text-sm">
      {pending > 0
        ? `${pending} note${pending > 1 ? 's' : ''} de cette grille ${pending > 1 ? 'attendent' : 'attend'} sur cet appareil. `
        : `Grille prête hors connexion jusqu’à ${formatDateTimeFr(new Date(grid.expires_at).toISOString())}. `}
      <Link to="/grades/offline" className="text-action text-[var(--color-action)]">
        Voir mes grilles hors connexion
      </Link>
    </p>
  )
}
