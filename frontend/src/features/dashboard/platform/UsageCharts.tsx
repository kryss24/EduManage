import type { PlatformDashboardDto, PlatformRole } from '../../../api/types/platform'
import { ChartFigure } from '../ChartFigure'
import { plural } from '../charts/chartFormat'

const ROLE_LABELS: Record<PlatformRole, string> = {
  SCHOOL_ADMIN: 'Direction',
  TEACHER: 'Enseignants',
  CASHIER: 'Caisse',
  PARENT: 'Parents',
}

const weekLabel = (week: string) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(week),
  )

/** Une ligne par rôle : un rôle à la traîne se voit sans comparer des couleurs. */
export function RoleAdoption({ data }: { data: PlatformDashboardDto }) {
  return (
    <ChartFigure
      title="Qui s’en sert"
      columns={['Semaine du', ...data.roles.map(({ role }) => ROLE_LABELS[role])]}
      rows={data.weeks.map((week, i) => [
        weekLabel(week),
        ...data.roles.map((role) => role.weekly_active[i] ?? 0),
      ])}
      emptyMessage="Aucun compte pour le moment."
      note="Personnes actives par semaine, sur 12 semaines. À droite, cette semaine sur le total des comptes."
    >
      <ul className="space-y-4">
        {data.roles.map(({ role, accounts_count, weekly_active }) => {
          const latest = weekly_active.at(-1) ?? 0
          const top = Math.max(1, ...weekly_active)
          return (
            <li key={role} className="grid grid-cols-[6rem_minmax(0,1fr)_4.5rem] items-end gap-3 text-sm">
              <span className="font-medium">{ROLE_LABELS[role]}</span>
              <span
                role="img"
                aria-label={`${ROLE_LABELS[role]} : de ${weekly_active[0] ?? 0} à ${latest} personnes actives par semaine`}
                className="flex h-10 items-end gap-0.5 border-b border-[var(--color-ruling)]"
              >
                {weekly_active.map((count, i) => (
                  <span
                    key={data.weeks[i]}
                    title={`Semaine du ${weekLabel(data.weeks[i]!)} : ${count}`}
                    className={`min-w-0 flex-1 rounded-t-[3px] ${i === weekly_active.length - 1 ? 'bg-[var(--color-primary)]' : 'bg-[#a9c1e2]'}`}
                    style={{ height: `${(count / top) * 100}%` }}
                  />
                ))}
              </span>
              <span className="text-right tabular-nums">
                <span className="font-bold">{latest}</span>{' '}
                <span className="text-[var(--color-text-muted)]">sur {accounts_count}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </ChartFigure>
  )
}

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
const SLOTS = ['0 h', '4 h', '8 h', '12 h', '16 h', '20 h']
/** Du plus calme au plus chargé, une seule teinte. */
const HEAT = ['#f1f5fb', '#cfe0f5', '#93b6e2', '#4a7fc4', '#0b4a9a']

export function BusyHours({ data }: { data: PlatformDashboardDto }) {
  const cells = data.busy_hours.flat()
  const top = Math.max(...cells, 0)
  const level = (count: number) =>
    count === 0 ? 0 : Math.min(HEAT.length - 1, Math.ceil((count / top) * (HEAT.length - 1)))
  const quietest = data.busy_hours
    .flatMap((slots, day) => slots.map((count, slot) => ({ count, day, slot })))
    .reduce((a, b) => (b.count < a.count ? b : a), { count: Infinity, day: 0, slot: 0 })

  return (
    <ChartFigure
      title="Quand"
      columns={['Jour', ...SLOTS.map((slot) => `Dès ${slot}`)]}
      rows={top === 0 ? [] : data.busy_hours.map((slots, day) => [DAYS[day]!, ...slots])}
      emptyMessage="Rien n’a été enregistré ces 30 derniers jours."
      note={`Actions sur 30 jours. Moment le plus calme pour une mise à jour : ${DAYS[quietest.day]!.toLowerCase()}, dès ${SLOTS[quietest.slot]}.`}
    >
      <div
        role="img"
        aria-label="Actions par jour et par tranche de 4 heures. Détail disponible en tableau."
        className="grid grid-cols-[5rem_repeat(6,minmax(0,1fr))] gap-0.5 text-xs"
      >
        <span />
        {SLOTS.map((slot) => (
          <span key={slot} className="pb-1 text-[var(--color-text-muted)]">
            {slot}
          </span>
        ))}
        {data.busy_hours.map((slots, day) => [
          <span key={DAYS[day]} className="self-center">
            {DAYS[day]}
          </span>,
          ...slots.map((count, slot) => (
            <span
              key={`${day}-${slot}`}
              title={`${DAYS[day]}, dès ${SLOTS[slot]} : ${plural(count, 'action')}`}
              className="h-6 rounded-[3px]"
              style={{ backgroundColor: HEAT[level(count)] }}
            />
          )),
        ])}
      </div>
    </ChartFigure>
  )
}
