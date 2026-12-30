import type { RemovedPupilDto } from '../../api/types/honorRolls'
import { formatAverage, pupilName } from './design'

interface RemovedPupilsProps {
  pupils: RemovedPupilDto[]
  isBusy: boolean
  onRestore: (student: string) => void
}

const formatDay = (date: string) =>
  new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

export function RemovedPupils({ pupils, isBusy, onRestore }: RemovedPupilsProps) {
  return (
    <section
      aria-labelledby="removed-title"
      className="rounded-xl border border-[var(--color-border)] bg-white p-4"
    >
      <h2 id="removed-title" className="mb-3 text-lg font-semibold">
        Retirés
      </h2>
      <ul className="divide-y divide-[var(--color-ruling)] border-t border-[var(--color-ruling)]">
        {pupils.map((pupil) => (
          <li
            key={pupil.student}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-sm"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <s className="text-[var(--color-text-muted)]">{pupilName(pupil)}</s>
                <span className="text-[var(--color-text-muted)] tabular-nums">
                  {formatAverage(pupil.average)}
                </span>
                <span className="rounded-full bg-[var(--color-danger-light)] px-2 py-0.5 text-xs font-medium break-words text-red-900">
                  {pupil.reason}
                </span>
              </p>
              <p className="mt-0.5 text-[var(--color-text-muted)]">
                le {formatDay(pupil.removed_at)} par {pupil.removed_by_name}
              </p>
            </div>
            <button
              type="button"
              aria-label={`Remettre ${pupilName(pupil)} au tableau`}
              disabled={isBusy}
              onClick={() => onRestore(pupil.student)}
              className="text-action cursor-pointer text-[var(--color-primary)] disabled:cursor-default disabled:opacity-50"
            >
              Remettre au tableau
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
