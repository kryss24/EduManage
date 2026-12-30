import { Link } from 'react-router-dom'
import { toIsoDate } from '../../utils/week'
import { clock, rollCallPath } from './format'
import { useRollCallsQuery } from './hooks'

/** Appels du jour de l'enseignant, faits et à faire. Rien sans cours aujourd'hui. */
export function TodayRollCalls() {
  const slots = useRollCallsQuery(toIsoDate(new Date())).data?.results
  if (!slots?.length) return null
  return (
    <section
      aria-labelledby="today-roll-calls"
      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
    >
      <h2 id="today-roll-calls" className="text-lg font-semibold">
        Appels d’aujourd’hui
      </h2>
      <ul className="mt-2 divide-y divide-[var(--color-ruling)]">
        {slots.map((slot) => (
          <li
            key={`${slot.classroom.id}-${slot.start_time}`}
            className="flex min-h-14 items-center justify-between gap-3 py-2"
          >
            <div>
              <p className="font-medium">
                {slot.label}, {slot.classroom.name}
              </p>
              <p className="text-sm text-[var(--color-text-muted)]">
                {slot.start_time} - {slot.end_time}
              </p>
            </div>
            {slot.done_at ? (
              <p className="text-sm text-[var(--color-text-muted)]">
                Terminé à {clock(slot.done_at)}
              </p>
            ) : slot.started ? (
              <Link
                to={rollCallPath({ ...slot, classroom: slot.classroom.id })}
                aria-label={`Faire l’appel, ${slot.label}, ${slot.classroom.name}`}
                className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-[var(--color-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
              >
                Faire l’appel
              </Link>
            ) : (
              <p className="text-sm text-[var(--color-text-muted)]">Pas encore commencé</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
