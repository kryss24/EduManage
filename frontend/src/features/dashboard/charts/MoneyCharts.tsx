import type { DashboardTuitionStatusDto } from '../../../api/types/dashboards'
import { formatMoney } from '../../../utils/formatters'
import { ChartFigure } from '../ChartFigure'
import { axisTop, monthLabel, plural, FLOW_IN, FLOW_OUT, type Data } from './chartFormat'
import { Legend, Swatch } from './ChartLegend'

export function CashFlowChart({ data }: Data) {
  const hasMovement = data.cash_flow.some((m) => m.tuition_collected > 0 || m.salaries_paid > 0)
  const months = hasMovement ? data.cash_flow : []
  const top = axisTop(Math.max(...months.flatMap((m) => [m.tuition_collected, m.salaries_paid]), 1))
  const total = (key: 'tuition_collected' | 'salaries_paid') =>
    months.reduce((sum, m) => sum + m[key], 0)

  return (
    <ChartFigure
      title="Entrées et sorties par mois"
      columns={['Mois', 'Pensions encaissées', 'Salaires versés']}
      rows={months.map((m) => [
        monthLabel(m.month, 'long'),
        formatMoney(m.tuition_collected),
        formatMoney(m.salaries_paid),
      ])}
      emptyMessage="Les mouvements apparaîtront dès le premier paiement."
      note={`Sur l’année : ${formatMoney(total('tuition_collected'))} encaissés, ${formatMoney(total('salaries_paid'))} de salaires.`}
    >
      <div
        role="img"
        aria-label={`Pensions encaissées et salaires versés, ${plural(months.length, 'mois', 'mois')}. Détail disponible en tableau.`}
        className="flex gap-2"
      >
        <div className="flex h-48 shrink-0 flex-col justify-between text-right text-[11px] leading-none tabular-nums text-[var(--color-text-muted)]">
          <span>{formatMoney(top, '')}</span>
          <span>{formatMoney(top / 2, '')}</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="squared-paper relative flex h-48 items-end border border-[var(--color-ruling)]">
            <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#a9bcd6]" />
            {months.map((m) => (
              <div
                key={m.month}
                title={`${monthLabel(m.month, 'long')} : ${formatMoney(m.tuition_collected)} encaissés, ${formatMoney(m.salaries_paid)} de salaires`}
                className="relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5"
              >
                {[
                  [m.tuition_collected, FLOW_IN] as const,
                  [m.salaries_paid, FLOW_OUT] as const,
                ].map(([amount, color]) => (
                  <span
                    key={color}
                    className="w-[34%] max-w-4 rounded-t-[4px]"
                    style={{ height: `${(amount / top) * 100}%`, backgroundColor: color }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-1 flex text-[11px]">
            {months.map((m) => (
              <span key={m.month} className="min-w-0 flex-1 text-center">
                <span className="hidden sm:inline">{monthLabel(m.month, 'short')}</span>
                <span className="uppercase sm:hidden">{monthLabel(m.month, 'long')[0]}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <Legend
        items={[
          { label: 'Pensions encaissées', mark: <Swatch color={FLOW_IN} /> },
          { label: 'Salaires versés', mark: <Swatch color={FLOW_OUT} /> },
        ]}
      />
    </ChartFigure>
  )
}

// ---- Situation des pensions ----
const TUITION_STATUS: Record<
  DashboardTuitionStatusDto['status'],
  { label: string; color: string }
> = {
  PAID: { label: 'Soldée', color: 'var(--color-success)' },
  PARTIAL: { label: 'En cours', color: 'var(--color-primary)' },
  PENDING: { label: 'Rien de versé, à échoir', color: '#6b7f99' },
  OVERDUE: { label: 'En retard', color: 'var(--color-accent)' },
  UNCONFIGURED: { label: 'Pension non fixée', color: '#c3d0e2' },
}

export function TuitionDonut({ data }: Data) {
  const { statuses } = data.tuition
  const total = statuses.reduce((sum, s) => sum + s.students_count, 0)
  const RADIUS = 48
  const length = 2 * Math.PI * RADIUS
  const arcs = statuses.map((s, i) => ({
    ...s,
    start: statuses.slice(0, i).reduce((sum, p) => sum + p.students_count, 0) / total,
    share: s.students_count / total,
  }))

  return (
    <ChartFigure
      title="Situation des pensions"
      columns={['Situation', 'Élèves']}
      rows={statuses.map((s) => [TUITION_STATUS[s.status].label, s.students_count])}
      emptyMessage="Aucun élève inscrit cette année."
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <svg
          viewBox="0 0 128 128"
          role="img"
          aria-label={`Situation des pensions : ${statuses
            .map((s) => `${TUITION_STATUS[s.status].label} ${s.students_count}`)
            .join(', ')}`}
          className="w-36 shrink-0"
        >
          <g transform="rotate(-90 64 64)" fill="none" strokeWidth="18">
            {arcs.map((arc) => (
              <circle
                key={arc.status}
                cx="64"
                cy="64"
                r={RADIUS}
                stroke={TUITION_STATUS[arc.status].color}
                // Un filet blanc sépare les parts
                strokeDasharray={`${Math.max(0.5, arc.share * length - (arcs.length > 1 ? 2 : 0))} ${length}`}
                strokeDashoffset={-arc.start * length}
              >
                <title>{`${TUITION_STATUS[arc.status].label} : ${plural(arc.students_count, 'élève')}`}</title>
              </circle>
            ))}
          </g>
          <text
            x="64"
            y="66"
            textAnchor="middle"
            fontSize="22"
            fontWeight="700"
            fill="currentColor"
          >
            {total}
          </text>
          <text x="64" y="80" textAnchor="middle" fontSize="10" fill="var(--color-text-muted)">
            élèves
          </text>
        </svg>
        <ul className="min-w-40 flex-1 divide-y divide-[var(--color-ruling)] text-sm">
          {statuses.map((s) => (
            <li key={s.status} className="flex items-center gap-2 py-1.5">
              <Swatch color={TUITION_STATUS[s.status].color} />
              <span className="min-w-0 flex-1">{TUITION_STATUS[s.status].label}</span>
              <strong className="tabular-nums">{s.students_count}</strong>
            </li>
          ))}
        </ul>
      </div>
    </ChartFigure>
  )
}
