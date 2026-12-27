import { Link } from 'react-router-dom'
import type { PlatformSchoolDto } from '../../../api/types/platform'
import { useAuth } from '../../../auth'
import { Button } from '../../../components/ui'
import { PLAN_LABELS } from '../../../utils/formatters'
import { plural } from '../charts/chartFormat'
import { daysBetween, STEPS, stepsDone, warnings } from './insights'

const TITLE = 'font-cursive text-lg leading-loose text-[var(--color-brand-navy)]'

export function Watchlist({ schools, now }: { schools: PlatformSchoolDto[]; now: number }) {
  const items = schools.flatMap((school) => {
    const reasons = warnings(school, now)
    return reasons.length > 0 ? [{ id: school.id, name: school.name, reasons }] : []
  })
  return (
    <section aria-labelledby="platform-watchlist">
      <h2 id="platform-watchlist" className={TITLE}>
        Écoles à appeler
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">Aucune : tout se passe bien.</p>
      ) : (
        <ul className="divide-y divide-[var(--color-ruling)] text-sm">
          {items.map((item) => (
            <li key={item.id} className="py-2.5">
              <span className="font-semibold">{item.name}</span>
              <ul className="list-disc pl-5">
                {item.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function lastSeen(school: PlatformSchoolDto, now: number) {
  if (!school.last_activity_at) return 'Jamais utilisée'
  const days = daysBetween(school.last_activity_at, now)
  return days === 0 ? 'Utilisée aujourd’hui' : `Utilisée il y a ${plural(days, 'jour')}`
}

const COUNTS = [
  ['Élèves', 'students_count', 'students_limit'],
  ['Classes', 'classrooms_count', 'classrooms_limit'],
  ['Actifs, 7 jours', 'active_users_count', null],
] as const

export function SchoolsOverview({ schools, now }: { schools: PlatformSchoolDto[]; now: number }) {
  const { setSelectedSchool } = useAuth()
  return (
    <section aria-labelledby="platform-schools">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="platform-schools" className={TITLE}>
          Écoles
        </h2>
        <Link to="/schools" className="text-action text-sm text-[var(--color-primary)]">
          Gérer les écoles
        </Link>
      </div>
      {schools.length === 0 && (
        <p className="text-sm text-[var(--color-text-muted)]">Aucune école pour le moment.</p>
      )}
      <ul className="divide-y divide-[var(--color-ruling)]">
        {schools.map((school) => (
          <li
            key={school.id}
            className="grid items-center gap-x-6 gap-y-2 py-3 text-sm lg:grid-cols-[minmax(0,1fr)_9rem_19rem_6rem]"
          >
            <div className="min-w-0">
              <h3 className="font-semibold break-words">{school.name}</h3>
              <p className="text-[var(--color-text-muted)]">
                {school.city} · {PLAN_LABELS[school.plan]} ·{' '}
                {school.is_active ? lastSeen(school, now) : 'Désactivée'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-text-muted)]">
                {stepsDone(school)} étapes sur {STEPS.length}
              </p>
              <span aria-hidden="true" className="mt-1.5 flex max-w-36 gap-0.5">
                {STEPS.map(({ key, label }) => (
                  <span
                    key={key}
                    title={label}
                    className={`h-2 flex-1 rounded-[2px] ${school.steps[key] ? 'bg-[var(--color-primary)]' : 'bg-[#d8e2f0]'}`}
                  />
                ))}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-3">
              {COUNTS.map(([label, count, limit]) => (
                <div key={label}>
                  <dt className="text-xs text-[var(--color-text-muted)]">{label}</dt>
                  <dd className="font-semibold tabular-nums">
                    {school[count]}
                    {limit && school[limit] !== null && (
                      <span className="font-normal text-[var(--color-text-muted)]">
                        {' '}
                        sur {school[limit]}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {school.is_active && (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Ouvrir ${school.name}`}
                onClick={() =>
                  setSelectedSchool({
                    id: school.id,
                    name: school.name,
                    currency: school.currency,
                    timezone: school.timezone,
                  })
                }
              >
                Ouvrir
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
