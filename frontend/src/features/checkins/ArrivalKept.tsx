import { Link } from 'react-router-dom'
import type { MyCheckInDto } from '../../api/types/checkIns'
import { clock, rollCallPath } from '../attendance/format'
import type { OfflineRecord } from '../offline/records'

const LINK =
  'flex min-h-11 items-center justify-center rounded-lg px-4 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]'

/** Arrivée scannée sans réseau : elle attend dans le téléphone. */
export function ArrivalKept({
  record,
  mine: { next, roll_call },
  back,
}: {
  record: OfflineRecord
  mine: MyCheckInDto
  back: string
}) {
  return (
    <div className="ruled-sheet mx-auto max-w-md rounded-xl border border-[var(--color-border)] text-sm leading-8">
      <div className="ruled-margin ml-6 px-4 pt-6 pb-8 sm:ml-12">
        <Link to={back} className="text-[var(--color-primary)]">
          ← Mes cours
        </Link>
        <h1 className="mt-2 text-[1.75rem] !leading-[3rem]">
          Arrivée scannée à {clock(record.at)}
        </h1>
        <p className="text-base font-bold">
          {[next?.label, next?.expected_room].filter(Boolean).join(', ')}
        </p>
        <p>
          Gardée dans le téléphone. Cette heure compte ; elle sera envoyée à l’école au retour du
          réseau.
        </p>
        {roll_call && (
          <Link
            to={rollCallPath({ ...roll_call, classroom: roll_call.classroom.id })}
            className={`mt-8 bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] ${LINK}`}
          >
            Faire l’appel de {roll_call.classroom.name}
          </Link>
        )}
        <Link to={back} className={`mt-2 ${LINK}`}>
          Revenir à mes cours
        </Link>
      </div>
    </div>
  )
}
