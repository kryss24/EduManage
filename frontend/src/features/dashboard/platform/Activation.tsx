import type { PlatformSchoolDto } from '../../../api/types/platform'
import { ChartFigure } from '../ChartFigure'
import { plural } from '../charts/chartFormat'
import { activation, RELIABLE_SCHOOLS, turningPoint } from './insights'

const percent = (value: number | null) => (value === null ? '—' : `${value} %`)

/** Le chemin d'une école, et l'étape à partir de laquelle elle reste. */
export function Activation({ schools, now }: { schools: PlatformSchoolDto[]; now: number }) {
  const total = schools.filter((school) => school.is_active).length
  const steps = activation(schools, now)
  const turning = turningPoint(steps)

  return (
    <ChartFigure
      title="Le déclic"
      columns={['Étape', 'Écoles', 'Délai médian', 'Actives avec', 'Actives sans']}
      rows={
        total === 0
          ? []
          : steps.map((step) => [
              step.label,
              `${step.reached} sur ${total}`,
              step.medianDays === null ? '—' : plural(step.medianDays, 'jour'),
              percent(step.inUseWith),
              percent(step.inUseWithout),
            ])
      }
      emptyMessage="Les étapes apparaîtront avec la première école."
      note={
        total < RELIABLE_SCHOOLS
          ? `Calculé sur ${plural(total, 'école')} : une piste, à confirmer à partir de ${RELIABLE_SCHOOLS}.`
          : 'Une école est active si quelqu’un s’en est servi ces 7 derniers jours.'
      }
    >
      {turning && (
        <p className="mb-4 max-w-prose text-sm">
          Étape qui distingue le mieux les écoles actives : <strong>{turning.label.toLowerCase()}</strong>.{' '}
          {percent(turning.inUseWith)} des écoles qui l’ont franchie sont actives cette semaine,
          contre {percent(turning.inUseWithout)} des autres.
        </p>
      )}
      <ol className="space-y-2">
        {steps.map((step) => (
          <li
            key={step.key}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 text-sm sm:grid-cols-[13rem_minmax(0,1fr)_3.5rem_7rem]"
          >
            <span className={step === turning ? 'font-bold' : 'font-medium'}>{step.label}</span>
            <span aria-hidden="true" className="order-last col-span-2 h-3 bg-[var(--color-bg)] sm:order-none sm:col-span-1">
              <span
                className="block h-full rounded-r-[4px]"
                style={{
                  width: `${(step.reached / total) * 100}%`,
                  backgroundColor: step === turning ? 'var(--color-accent)' : 'var(--color-primary)',
                }}
              />
            </span>
            <span className="text-right font-bold tabular-nums">
              {step.reached}
              <span className="font-normal text-[var(--color-text-muted)]"> / {total}</span>
            </span>
            <span className="hidden text-right text-[var(--color-text-muted)] sm:block">
              {step.medianDays === null ? '—' : `en ${plural(step.medianDays, 'jour')}`}
            </span>
          </li>
        ))}
      </ol>
    </ChartFigure>
  )
}
