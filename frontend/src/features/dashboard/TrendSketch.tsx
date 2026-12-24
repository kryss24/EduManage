import type { TeacherDashboardSubjectDto } from '../../api/types/dashboards'
import { formatGradeNumber } from '../../utils/gradeCalculations'

const WIDTH = 240
const HEIGHT = 84

/** Une petite courbe par matière, toutes à la même échelle pour rester comparables. */
export function TrendSketch({ subjects }: { subjects: TeacherDashboardSubjectDto[] }) {
  const averages = subjects.flatMap((s) => s.evolution.map((p) => p.average ?? 0))
  const low = Math.max(0, Math.floor(Math.min(...averages)) - 1)
  const high = Math.min(20, Math.max(low + 4, Math.ceil(Math.max(...averages)) + 1))
  const toY = (value: number) => HEIGHT - 10 - ((value - low) / (high - low)) * (HEIGHT - 20)

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {subjects.map((subject) => {
        const step = (WIDTH - 24) / (subject.evolution.length - 1)
        const points = subject.evolution.map((p, i) => ({
          ...p,
          x: 12 + i * step,
          y: toY(p.average ?? 0),
        }))
        const last = points[points.length - 1]!
        return (
          <li key={subject.subject}>
            <p className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate font-medium">{subject.subject_name}</span>
              <span className="font-bold tabular-nums text-[var(--color-brand-navy)]">
                {formatGradeNumber(last.average)}
              </span>
            </p>
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-label={`${subject.subject_name} : ${points
                .map((p) => `${p.label} ${formatGradeNumber(p.average)}`)
                .join(', ')}`}
              className="squared-paper mt-1 w-full border border-[var(--color-ruling)]"
            >
              <polyline
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {points.map((p) => (
                <g key={p.sequence_id}>
                  <circle cx={p.x} cy={p.y} r="4" fill="var(--color-primary)" />
                  {/* Zone de survol plus large que le point */}
                  <circle cx={p.x} cy={p.y} r="14" fill="transparent">
                    <title>{`${p.label} : ${formatGradeNumber(p.average)} / 20`}</title>
                  </circle>
                </g>
              ))}
            </svg>
            <p className="flex justify-between text-xs text-[var(--color-text-muted)]">
              <span>{points[0]!.label}</span>
              <span>{last.label}</span>
            </p>
          </li>
        )
      })}
    </ul>
  )
}
