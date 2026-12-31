import { Link } from 'react-router-dom'
import { isRefused } from '../../api/client'
import { getHumanErrorMessage } from '../../api/errors'
import type { MyCheckInDto } from '../../api/types/checkIns'
import { Alert } from '../../components/ui'
import { longDay } from '../../utils/week'
import { ArrivalDone } from './ArrivalDone'
import { ArrivalKept } from './ArrivalKept'
import { arrivalKeptFor, mineFromWeek } from './offlineArrival'
import { useOfflineRecords, useOfflineWeek } from '../offline/useOfflineAttendance'
import { useIsOnline } from '../offline/useOfflineGrids'
import { useClock } from '../timetable/useClock'
import { useCheckInMutation, useMyCheckInQuery } from './hooks'
import { ScanFrame } from './ScanFrame'

const BACK = '/my-lessons'
const WIDE_LINK =
  'flex min-h-12 items-center justify-center rounded-lg border border-[var(--color-border)] bg-white px-4 text-sm font-medium hover:bg-[var(--color-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]'

/** L'enseignant scanne le QR de sa salle, puis passe à l'appel. */
export function CheckInPage() {
  const query = useMyCheckInQuery()
  const checkIn = useCheckInMutation()
  const kept = useOfflineWeek()
  const records = useOfflineRecords()
  const isOnline = useIsOnline()
  // Le pointage s'ouvre avec l'heure, même sans réseau
  useClock()
  const isCut = !isOnline || (query.isError && !isRefused(query.error))
  const mine = query.data ?? (isCut && kept ? mineFromWeek(kept) : undefined)
  const waiting = mine?.next && arrivalKeptFor(records, mine.next)
  if (waiting && !mine.next?.arrived_at) {
    return <ArrivalKept record={waiting} mine={mine} back={BACK} />
  }
  if (mine?.open && mine.next?.arrived_at) return <ArrivalDone mine={mine} back={BACK} />
  return (
    <div className="mx-auto flex max-w-md flex-col">
      <Link to={BACK} className="text-action text-sm text-[var(--color-primary)]">
        ← Mes cours
      </Link>
      <h1 className="text-[2rem]">Pointer mon arrivée</h1>
      {!mine && !isOnline && kept !== undefined ? (
        <Alert variant="info" title="Vos cours ne sont pas dans ce téléphone">
          Retrouvez du réseau pour pointer, ou prévenez la direction : elle peut noter votre arrivée.
        </Alert>
      ) : !mine && query.isError ? (
        <Alert variant="danger">{getHumanErrorMessage(query.error)}</Alert>
      ) : !mine ? (
        <p role="status" className="text-sm text-[var(--color-text-muted)]">
          Chargement de votre cours...
        </p>
      ) : (
        <>
          <NextLesson mine={mine} />
          {mine.active && mine.open && mine.next?.state !== 'ABSENT' && (
            <ScanFrame
              isSending={checkIn.isPending}
              error={checkIn.error}
              onCode={checkIn.mutate}
              onRetry={checkIn.reset}
            />
          )}
        </>
      )}
      <Link to={BACK} className={`mt-8 ${WIDE_LINK}`}>
        Annuler
      </Link>
    </div>
  )
}

function NextLesson({ mine }: { mine: MyCheckInDto }) {
  const { active, open, next, lesson } = mine
  if (!active) return <p className="text-sm">Votre école n’utilise pas le pointage.</p>
  if (!next) return <p className="text-sm">Vous n’avez plus de cours aujourd’hui.</p>
  const where = lesson ?? { ...next, room: next.expected_room }
  return (
    <>
      <p className="font-bold">
        {lesson ? `${lesson.subject}, ${lesson.classroom}` : next.label}
      </p>
      <p className="text-sm text-[var(--color-text-muted)] first-letter:uppercase">
        {longDay(next.date)}, {where.start_time} - {where.end_time}
        {where.room && `, ${where.room}`}
      </p>
      {next.state === 'ABSENT' ? (
        <p className="mt-4 text-sm">
          La direction vous a noté absent. En cas d’erreur, prévenez-la.
        </p>
      ) : (
        !open && (
          <p className="mt-4 text-sm">Le pointage s’ouvrira un peu avant {next.start_time}.</p>
        )
      )}
    </>
  )
}
