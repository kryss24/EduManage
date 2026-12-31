import { Link } from 'react-router-dom'
import type { MyCheckInDto } from '../../api/types/checkIns'
import { rollCallPath } from '../attendance/format'
import { ownShiftText, shortDay } from './format'

const LINK = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]'

/** Page de cahier : l'arrivée notée, puis celles de la semaine avec leur date en marge. */
export function ArrivalDone({ mine, back }: { mine: MyCheckInDto; back: string }) {
  const { lesson, roll_call, week } = mine
  const next = mine.next!
  return (
    <div className="ruled-sheet mx-auto max-w-md rounded-xl border border-[var(--color-border)] text-sm leading-8">
      <div className="ruled-margin ml-24 px-4 pt-6 pb-8">
        <Link to={back} className={`text-[var(--color-primary)] ${LINK}`}>
          ← Mes cours
        </Link>
        <h1 className="mt-2 text-[1.75rem] !leading-[3rem]">Arrivée notée à {next.arrived_at}</h1>
        <p className="mt-4 flex flex-wrap justify-between gap-x-3">
          <span className="text-lg font-bold">
            {next.other_room ?? (lesson?.room || next.expected_room || next.label)}
          </span>
          <span
            className={`font-semibold ${next.state === 'LATE' ? 'text-[#a63b00]' : 'text-[var(--color-primary)]'}`}
          >
            {next.state === 'LATE' ? `Retard de ${next.late_minutes} min` : 'À l’heure'}
          </span>
        </p>
        {next.other_room && next.expected_room && (
          <p>Salle prévue : {next.expected_room}. La direction en est informée.</p>
        )}
        {lesson && (
          <>
            <p className="text-base">
              {lesson.subject}, {lesson.classroom}
            </p>
            <p className="text-[var(--color-text-muted)]">
              {lesson.start_time} - {lesson.end_time}
            </p>
          </>
        )}
        {roll_call && (
          <Link
            to={rollCallPath({ ...roll_call, classroom: roll_call.classroom.id })}
            className={`mt-8 flex min-h-12 items-center justify-center rounded-lg bg-[var(--color-primary)] px-4 text-center font-medium text-white hover:bg-[var(--color-primary-hover)] ${LINK}`}
          >
            Faire l’appel de {roll_call.classroom.name}
          </Link>
        )}
        <Link
          to={back}
          className={`mt-2 flex min-h-11 items-center justify-center font-medium ${LINK}`}
        >
          {roll_call ? 'Plus tard' : 'Revenir à mes cours'}
        </Link>
      </div>
      {week.length > 0 && (
        <section aria-labelledby="own-week">
          <h2 id="own-week" className="ruled-margin ml-24 px-4 text-lg leading-8 font-bold">
            Mes arrivées cette semaine
          </h2>
          <ul className="pb-6">
            {week.map((shift) => (
              <li key={`${shift.date}-${shift.start_time}`} className="flex">
                <span className="w-24 shrink-0 pr-2 text-right text-xs leading-8 text-[var(--color-text-muted)]">
                  {shortDay(shift.date)}
                </span>
                <span className="ruled-margin min-w-0 px-4">{ownShiftText(shift)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
