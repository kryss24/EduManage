import { Link } from 'react-router-dom'
import { shiftText } from './format'
import { useMyCheckInQuery } from './hooks'

const LINK =
  'inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]'

/** En haut de « Mes cours », quand l'école utilise le pointage et qu'un cours approche. */
export function CheckInCard() {
  const mine = useMyCheckInQuery().data
  if (!mine?.active || !mine.next) return null
  const { next, open } = mine
  const isNoted = next.state !== 'WAITING' && next.state !== 'MISSING'
  return (
    <section
      aria-label="Mon arrivée"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
    >
      <div>
        <h2 className="text-lg font-semibold">Mon arrivée</h2>
        <p className="text-sm text-[var(--color-text-muted)]">
          {isNoted
            ? [next.label, next.arrived_at, shiftText(next)].filter(Boolean).join(' · ')
            : [`${next.label} à ${next.start_time}`, next.expected_room].filter(Boolean).join(', ')}
        </p>
      </div>
      {isNoted ? (
        <Link to="/check-in" className={`${LINK} text-[var(--color-primary)]`}>
          Voir mes arrivées
        </Link>
      ) : open ? (
        <Link
          to="/check-in"
          className={`${LINK} bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]`}
        >
          Pointer mon arrivée
        </Link>
      ) : (
        <p className="text-sm text-[var(--color-text-muted)]">Pas encore ouvert</p>
      )}
    </section>
  )
}
