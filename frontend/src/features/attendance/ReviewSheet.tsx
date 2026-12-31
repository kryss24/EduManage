import { useState } from 'react'
import type { MarkStatus } from '../../api/types/attendance'
import { PersonAvatar } from '../../components/ui'
import { clock, markText } from './format'
import { MarkButtons, MinutesField, type MarkDraft } from './MarkFields'
import { nameOf, type Outcome } from './rollDraft'

const SHOWN = 3

interface Props {
  rows: Outcome[]
  marks: Record<string, MarkDraft>
  lateAfter: number
  onChoose: (student: string, status: MarkStatus) => void
  onMinutes: (student: string, minutes: string) => void
  onRemoveScan: (student: string) => void
}

/** Après le scan : les élèves sans scan d'abord, absents sauf si l'enseignant les voit. */
export function ReviewSheet(props: Props) {
  const { rows, marks, lateAfter, onChoose, onMinutes, onRemoveScan } = props
  const [showsAll, setShowsAll] = useState(false)
  const scanned = rows.filter((row) => row.at)
  const others = rows.filter((row) => !row.at)
  return (
    <>
      <section aria-labelledby="not-scanned" className="mt-6">
        <h2 id="not-scanned" className="text-lg leading-8 font-semibold">
          Non scannés ({others.length})
        </h2>
        {others.length > 0 && (
          <p className="bg-[var(--color-surface)] text-sm text-[var(--color-text-muted)]">
            Ils seront notés absents. Touchez « Présent » si l’élève est là sans sa carte.
          </p>
        )}
        <ul className="mt-2 divide-y divide-[var(--color-ruling)] bg-[var(--color-surface)]">
          {others.map(({ pupil, status }) => (
            <li key={pupil.id} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  <PersonAvatar
                    firstName={pupil.first_name}
                    lastName={pupil.last_name}
                    photoUrl={pupil.photo_url}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium wrap-anywhere">{nameOf(pupil)}</p>
                    {status !== 'ABSENT' && (
                      <p className="text-xs text-[var(--color-text-muted)]">sans carte</p>
                    )}
                  </div>
                </div>
                <MarkButtons
                  pupil={nameOf(pupil)}
                  choices={['PRESENT', 'LATE']}
                  status={status}
                  onChoose={(next) => onChoose(pupil.id, next)}
                />
              </div>
              {status === 'LATE' && (
                <div className="mt-1 flex justify-end">
                  <MinutesField
                    pupil={nameOf(pupil)}
                    value={marks[pupil.id]!.minutes}
                    lateAfter={lateAfter}
                    onChange={(minutes) => onMinutes(pupil.id, minutes)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="scanned" className="mt-8 pb-4">
        <h2 id="scanned" className="text-lg leading-8 font-semibold">
          Scannés ({scanned.length})
        </h2>
        <ul className="bg-[var(--color-surface)] text-sm leading-8">
          {(showsAll ? scanned : scanned.slice(0, SHOWN)).map(({ pupil, status, minutes, at }) => (
            <li key={pupil.id} className="flex items-baseline justify-between gap-3">
              <span>
                {nameOf(pupil)}, {clock(at!)}, {markText(status, minutes).toLowerCase()}
              </span>
              {showsAll && (
                <button
                  type="button"
                  onClick={() => onRemoveScan(pupil.id)}
                  aria-label={`Retirer le scan de ${nameOf(pupil)}`}
                  className="text-action shrink-0 text-[var(--color-primary)]"
                >
                  Retirer
                </button>
              )}
            </li>
          ))}
        </ul>
        {scanned.length > SHOWN && (
          <button
            type="button"
            aria-expanded={showsAll}
            onClick={() => setShowsAll(!showsAll)}
            className="text-action text-sm font-medium text-[var(--color-primary)] underline underline-offset-4"
          >
            {showsAll ? 'Voir moins' : `Voir les ${scanned.length} élèves`}
          </button>
        )}
      </section>
    </>
  )
}
