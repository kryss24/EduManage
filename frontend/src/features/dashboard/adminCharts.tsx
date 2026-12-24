import type { ReactNode } from 'react'
import type {
  AdminDashboardDto,
  DashboardGradeProgressDto,
  DashboardTuitionStatusDto,
} from '../../api/types/dashboards'
import { formatMoney } from '../../utils/formatters'
import { formatGradeNumber } from '../../utils/gradeCalculations'
import { ChartFigure } from './ChartFigure'

type Data = { data: AdminDashboardDto }

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count > 1 ? many : one}`
}

function Legend({ items }: { items: { label: string; mark: ReactNode }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          {item.mark}
          {item.label}
        </li>
      ))}
    </ul>
  )
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="h-3 w-3 shrink-0 rounded-[3px]"
      style={{ backgroundColor: color }}
    />
  )
}

// ---- Entrées et sorties ----

const FLOW_IN = 'var(--color-primary)'
const FLOW_OUT = 'var(--color-accent)'

function monthLabel(month: string, style: 'short' | 'long') {
  return new Intl.DateTimeFormat('fr-FR', {
    month: style,
    timeZone: 'UTC',
    ...(style === 'long' && { year: 'numeric' }),
  }).format(new Date(`${month}-01T00:00:00Z`))
}

/** Repère rond de l'axe, juste au-dessus de la plus grande valeur (1, 2 ou 5 × 10ⁿ). */
function axisTop(max: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, max)))
  return ([1, 2, 5].find((step) => step * power >= max) ?? 10) * power
}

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

// ---- Évolution de la moyenne ----

export function AverageLine({ data }: Data) {
  const WIDTH = 480
  const HEIGHT = 200
  const active = data.headcounts.filter((c) => c.students_count > 0).length
  const partial = data.evolution.filter((p) => p.published_classrooms_count < active)
  const values = data.evolution.map((p) => p.average ?? 0)
  const low = Math.max(0, Math.floor(Math.min(...values)) - 2)
  const high = Math.min(20, Math.ceil(Math.max(...values)) + 2)
  const points = data.evolution.map((p, i) => ({
    ...p,
    x: values.length === 1 ? WIDTH / 2 : 48 + (i * (WIDTH - 96)) / (values.length - 1),
    y: HEIGHT - 34 - (((p.average ?? 0) - low) / (high - low)) * (HEIGHT - 70),
  }))

  return (
    <ChartFigure
      title="Évolution de la moyenne"
      columns={['Séquence', 'Moyenne sur 20', 'Classes publiées']}
      rows={data.evolution.map((p) => [
        p.label,
        formatGradeNumber(p.average),
        p.published_classrooms_count,
      ])}
      emptyMessage="La moyenne apparaîtra dès les premiers résultats publiés."
      note={
        <>
          Échelle resserrée, de {low} à {high} sur 20.
          {partial.length > 0 &&
            ` Résultats encore partiels : ${partial
              .map((p) => `${p.label}, ${p.published_classrooms_count} classes sur ${active}`)
              .join(' ; ')}.`}
        </>
      }
    >
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Moyenne de l’école : ${data.evolution
          .map((p) => `${p.label} ${formatGradeNumber(p.average)} sur 20`)
          .join(', ')}`}
        className="squared-paper w-full border border-[var(--color-ruling)]"
      >
        <polyline
          points={points.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {points.map((p) => (
          <g key={p.sequence_id} textAnchor="middle">
            <circle
              cx={p.x}
              cy={p.y}
              r="5.5"
              fill="var(--color-primary)"
              stroke="var(--color-surface)"
              strokeWidth="2"
            />
            <g
              stroke="var(--color-surface)"
              strokeWidth="5"
              paintOrder="stroke"
              fill="var(--color-brand-navy)"
            >
              <text x={p.x} y={p.y - 13} fontSize="15" fontWeight="700">
                {formatGradeNumber(p.average)}
              </text>
              <text x={p.x} y={HEIGHT - 10} fontSize="14">
                {p.label}
              </text>
            </g>
            <rect x={p.x - 40} y="0" width="80" height={HEIGHT} fill="transparent">
              <title>{`${p.label} : ${formatGradeNumber(p.average)} / 20, ${plural(p.published_classrooms_count, 'classe publiée', 'classes publiées')}`}</title>
            </rect>
          </g>
        ))}
      </svg>
    </ChartFigure>
  )
}

// ---- Répartition des moyennes ----

function rangeLabel({ min, max }: { min: number; max: number }) {
  if (min === 0) return `Moins de ${max}`
  return max === 20 ? `${min} et plus` : `${min} à ${max}`
}

export function AverageHistogram({ data }: Data) {
  const ranges = data.average_distribution
  const top = Math.max(1, ...ranges.map((r) => r.students_count))
  const below = ranges.find((r) => r.min === 0)?.students_count ?? 0

  return (
    <ChartFigure
      title="Répartition des moyennes"
      columns={['Moyenne sur 20', 'Élèves']}
      rows={ranges.map((r) => [rangeLabel(r), r.students_count])}
      emptyMessage="La répartition apparaîtra dès les premiers résultats publiés."
      note={
        below > 0
          ? `${plural(below, 'élève')} sous la moyenne sur l’année.`
          : 'Aucun élève sous la moyenne sur l’année.'
      }
    >
      <div
        role="img"
        aria-label={`Élèves par moyenne : ${ranges
          .map((r) => `${rangeLabel(r)}, ${r.students_count}`)
          .join(' ; ')}`}
      >
        <div className="squared-paper flex h-44 items-end gap-0.5 border border-[var(--color-ruling)] px-2 pt-7">
          {ranges.map((r) => (
            <div
              key={r.min}
              title={`${rangeLabel(r)} : ${plural(r.students_count, 'élève')}`}
              className="flex h-full flex-1 flex-col items-center justify-end"
            >
              <span className="bg-[var(--color-surface)] px-1 text-xs font-bold tabular-nums text-[var(--color-brand-navy)]">
                {r.students_count}
              </span>
              <span
                className="mt-0.5 w-full rounded-t-[4px]"
                style={{
                  height: `${(r.students_count / top) * 85}%`,
                  backgroundColor: r.min === 0 ? '#b3261e' : 'var(--color-primary)',
                }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-0.5 px-2 text-[11px] leading-tight">
          {ranges.map((r) => (
            <span key={r.min} className="flex-1 text-center">
              {rangeLabel(r)}
            </span>
          ))}
        </div>
      </div>
    </ChartFigure>
  )
}

// ---- Moyenne par classe ----

export function ClassroomAverages({ data }: Data) {
  const rows = data.headcounts.filter((c) => c.average !== null)
  const school = data.school_average

  return (
    <ChartFigure
      title="Moyenne par classe"
      columns={['Classe', 'Moyenne sur 20']}
      rows={rows.map((c) => [c.classroom_name, formatGradeNumber(c.average)])}
      emptyMessage="Les moyennes apparaîtront dès les premiers résultats publiés."
      note={school !== null && `Trait orange : moyenne de l’école, ${formatGradeNumber(school)}.`}
    >
      <ul>
        {rows.map((c) => (
          <li
            key={c.classroom}
            title={`${c.classroom_name} : ${formatGradeNumber(c.average)} / 20`}
            className="flex items-center gap-3 text-sm"
          >
            <span className="w-14 shrink-0 truncate font-medium">{c.classroom_name}</span>
            <span aria-hidden="true" className="relative h-8 flex-1">
              <span className="absolute inset-x-0 top-1/2 border-t border-[#a9bcd6]" />
              {school !== null && (
                <span
                  className="absolute inset-y-0 border-l-2 border-dashed border-[var(--color-accent)]"
                  style={{ left: `${(school / 20) * 100}%` }}
                />
              )}
              <span
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--color-surface)] bg-[var(--color-primary)]"
                style={{ left: `${((c.average ?? 0) / 20) * 100}%` }}
              />
            </span>
            <span className="w-11 text-right font-bold tabular-nums">
              {formatGradeNumber(c.average)}
            </span>
          </li>
        ))}
      </ul>
      <div
        aria-hidden="true"
        className="ruler mr-14 ml-[68px] flex justify-between pb-2 text-[11px] text-[var(--color-text-muted)]"
      >
        <span>0</span>
        <span>10</span>
        <span>20</span>
      </div>
    </ChartFigure>
  )
}

// ---- Élèves par classe ----

export function Headcounts({ data }: Data) {
  const max = Math.max(1, ...data.headcounts.map((c) => c.students_count))

  return (
    <ChartFigure
      title="Élèves par classe"
      columns={['Classe', 'Filles', 'Garçons', 'Total']}
      rows={data.headcounts.map((c) => [
        c.classroom_name,
        c.girls_count,
        c.boys_count,
        c.students_count,
      ])}
      emptyMessage="Aucune classe pour cette année."
    >
      <ul className="space-y-1.5">
        {data.headcounts.map((c) => (
          <li
            key={c.classroom}
            title={`${c.classroom_name} : ${plural(c.girls_count, 'fille')}, ${plural(c.boys_count, 'garçon')}`}
            className="flex items-center gap-3 text-sm"
          >
            <span className="w-14 shrink-0 truncate font-medium">{c.classroom_name}</span>
            <span
              aria-hidden="true"
              className="flex h-3 flex-1 gap-0.5 bg-[var(--color-bg)]"
            >
              {[[c.girls_count, FLOW_OUT] as const, [c.boys_count, FLOW_IN] as const].map(
                ([count, color]) => (
                  <span
                    key={color}
                    className="h-full last:rounded-r-[4px]"
                    style={{ width: `${(count / max) * 100}%`, backgroundColor: color }}
                  />
                ),
              )}
            </span>
            <span className="w-7 text-right font-bold tabular-nums">{c.students_count}</span>
          </li>
        ))}
      </ul>
      <Legend
        items={[
          { label: 'Filles', mark: <Swatch color={FLOW_OUT} /> },
          { label: 'Garçons', mark: <Swatch color={FLOW_IN} /> },
        ]}
      />
    </ChartFigure>
  )
}

// ---- Avancement des notes ----

type ProgressStatus = DashboardGradeProgressDto['sequences'][number]['status']

/** Une lettre en plus de la couleur, comme dans un registre d'appel. */
const PROGRESS: Record<ProgressStatus, { label: string; letter: string; className: string }> = {
  PUBLISHED: {
    label: 'Publiées',
    letter: 'P',
    className: 'bg-[var(--color-primary)] text-white',
  },
  VALIDATED: { label: 'Validées', letter: 'V', className: 'bg-[#cfe0f5] text-[#032b61]' },
  SUBMITTED: { label: 'À valider', letter: 'S', className: 'bg-[#ffe3cf] text-[#7a2f00]' },
  OPEN: {
    label: 'En saisie',
    letter: 'E',
    className: 'border border-[#6b7f99] text-[var(--color-text)]',
  },
  EMPTY: { label: 'Vides', letter: '·', className: 'text-[var(--color-text-muted)]' },
}

function ProgressMark({ status }: { status: ProgressStatus }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-xs font-bold ${PROGRESS[status].className}`}
    >
      {PROGRESS[status].letter}
    </span>
  )
}

/** Déjà un tableau : pas besoin d'une seconde version. */
export function GradeRegister({ data }: Data) {
  const sequences = data.grade_progress[0]?.sequences ?? []

  return (
    <section>
      <h2 className="font-cursive text-lg leading-loose text-[var(--color-brand-navy)]">
        Avancement des notes
      </h2>
      {sequences.length === 0 ? (
        <p className="py-3 text-sm text-[var(--color-text-muted)]">
          Aucune séquence ou aucune classe avec des élèves cette année.
        </p>
      ) : (
        <>
          <table className="mt-2 w-full text-center text-sm">
            <caption className="sr-only">Avancement des notes par classe et par séquence</caption>
            <thead className="border-b border-[var(--color-ruling)] text-xs text-[var(--color-text-muted)]">
              <tr>
                <th scope="col" className="py-1.5 text-left font-medium">
                  Classe
                </th>
                {sequences.map((s) => (
                  <th key={s.sequence} scope="col" className="font-medium">
                    <span className="sr-only">Séquence </span>
                    {s.sequence_number}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-ruling)]">
              {data.grade_progress.map((row) => (
                <tr key={row.classroom}>
                  <th scope="row" className="py-1 text-left font-medium">
                    {row.classroom_name}
                  </th>
                  {row.sequences.map((s) => (
                    <td
                      key={s.sequence}
                      title={`${row.classroom_name}, séquence ${s.sequence_number} : ${PROGRESS[s.status].label.toLowerCase()}`}
                      className="py-1"
                    >
                      <ProgressMark status={s.status} />
                      <span className="sr-only">{PROGRESS[s.status].label}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <Legend
            items={(Object.keys(PROGRESS) as ProgressStatus[]).map((status) => ({
              label: PROGRESS[status].label,
              mark: <ProgressMark status={status} />,
            }))}
          />
        </>
      )}
    </section>
  )
}
