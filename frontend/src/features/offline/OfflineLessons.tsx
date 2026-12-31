import { Link } from 'react-router-dom'
import type { RollCallSlotDto } from '../../api/types/attendance'
import { longDay } from '../../utils/week'
import { hasBegun, rollCallPath } from '../attendance/format'
import { isSameCall } from '../attendance/useRollCall'
import { arrivalKeptFor, mineFromWeek } from '../checkins/offlineArrival'
import { useClock } from '../timetable/useClock'
import { useOfflineRecords } from './useOfflineAttendance'
import { WaitingRecords } from './WaitingRecords'
import type { OfflineWeek } from './week'

const ACTION =
  'inline-flex min-h-11 shrink-0 items-center rounded-lg bg-[var(--color-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]'

/** « Mes cours » sans réseau : la journée, d'après ce que le téléphone a gardé. */
export function OfflineLessons({ kept }: { kept: OfflineWeek }) {
  const { today } = useClock(kept.offset)
  const records = useOfflineRecords()
  const slots = kept.week.slots.filter((slot) => slot.date === today)
  const sent = records.filter((record) => record.state === 'SENT')
  const { active, open, next } = mineFromWeek(kept)
  const canCheckIn =
    active &&
    open &&
    next &&
    !next.arrived_at &&
    next.state !== 'ABSENT' &&
    !arrivalKeptFor(records, next)
  return (
    <div className="ruled-sheet max-w-2xl rounded-xl border border-[var(--color-border)]">
      <div className="ruled-margin ml-5 space-y-6 py-5 pr-3 pl-3 sm:ml-10 sm:px-5">
        <div>
          <h1 className="text-[1.75rem]">Mes cours</h1>
          <p className="text-sm text-[var(--color-text-muted)] first-letter:uppercase">
            {longDay(today)}
          </p>
        </div>
        <WaitingRecords />
        {canCheckIn && (
          <section
            aria-label="Mon arrivée"
            className="flex flex-wrap items-center justify-between gap-3 bg-[var(--color-surface)] text-sm"
          >
            <p>
              <span className="font-semibold">Mon arrivée</span>, {next.label} à {next.start_time}
            </p>
            <Link to="/check-in" className={ACTION}>
              Pointer mon arrivée
            </Link>
          </section>
        )}
        <section aria-labelledby="day-lessons">
          <h2 id="day-lessons" className="text-lg leading-8 font-semibold">
            Cours du jour
          </h2>
          {slots.length === 0 ? (
            <p className="text-sm">Aucun appel à faire aujourd’hui.</p>
          ) : (
            <ul className="mt-1 divide-y divide-[var(--color-ruling)] border-y border-[var(--color-ruling)] bg-[var(--color-surface)]">
              {slots.map((slot) => (
                <li
                  key={`${slot.classroom.id}-${slot.start_time}`}
                  className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm"
                >
                  <span className="font-medium">
                    {slot.start_time} · {slot.label} · {slot.classroom.name}
                  </span>
                  <SlotAction
                    slot={slot}
                    isKept={records.some(
                      (r) => r.state === 'WAITING' && isSameCall(r, target(slot)),
                    )}
                    isSent={sent.some((r) => isSameCall(r, target(slot)))}
                    isStarted={hasBegun(slot, kept.week.opens_before, kept.offset)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="sent-today">
          <h2 id="sent-today" className="text-lg leading-8 font-semibold">
            Déjà envoyés aujourd’hui
          </h2>
          {sent.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">Aucun envoi pour l’instant</p>
          ) : (
            <ul className="text-sm leading-8">
              {sent.map((record) => (
                <li key={record.id}>{record.text}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

const target = (slot: RollCallSlotDto) => ({ ...slot, classroom: slot.classroom.id })

interface SlotActionProps {
  slot: RollCallSlotDto
  isKept: boolean
  isSent: boolean
  isStarted: boolean
}

function SlotAction({ slot, isKept, isSent, isStarted }: SlotActionProps) {
  if (slot.id || isSent) return <span className="text-[var(--color-text-muted)]">Appel terminé</span>
  if (isKept) {
    return (
      <span className="rounded-full bg-[var(--color-primary-light)] px-2.5 py-1 text-xs font-medium">
        Appel gardé dans le téléphone
      </span>
    )
  }
  if (!isStarted) return <span className="text-[var(--color-text-muted)]">À venir</span>
  return (
    <Link
      to={rollCallPath(target(slot))}
      aria-label={`Faire l’appel, ${slot.label}, ${slot.classroom.name}`}
      className={ACTION}
    >
      Faire l’appel
    </Link>
  )
}
