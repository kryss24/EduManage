import { formatGradeNumber } from '../../../utils/gradeCalculations'
import { ChartFigure } from '../ChartFigure'
import { plural, rangeLabel, type Data } from './chartFormat'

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
