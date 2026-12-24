import type { SequenceEvolutionPointDto } from '../../api/types/grades'
import { formatGradeNumber } from '../../utils/gradeCalculations'

const WIDTH = 320
const HEIGHT = 150
const TOP = 26
const BOTTOM = 118

/** Courbe tracée sur papier quadrillé ; chaque moyenne est écrite à côté du point. */
export function EvolutionSketch({
  points,
  selectedId,
}: {
  points: SequenceEvolutionPointDto[]
  /** Séquence affichée sur la page, marquée au stylo rouge. */
  selectedId?: string
}) {
  const known = points.filter((p): p is typeof p & { average: number } => p.average !== null)

  if (known.length < 2) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]">
        La courbe apparaîtra dès la deuxième séquence publiée.
      </p>
    )
  }

  const step = (WIDTH - 64) / (known.length - 1)
  // Échelle resserrée autour des moyennes : sur 0-20 la courbe paraît plate
  const averages = known.map((p) => p.average)
  const low = Math.max(0, Math.floor(Math.min(...averages)) - 1)
  const high = Math.min(20, Math.max(low + 5, Math.ceil(Math.max(...averages)) + 1))
  const toY = (value: number) => BOTTOM - ((value - low) / (high - low)) * (BOTTOM - TOP)
  const showPassMark = low < 10 && high > 10
  const plotted = known.map((p, i) => ({
    ...p,
    x: 32 + i * step,
    y: toY(p.average),
  }))

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Moyennes : ${known
        .map((p) => `${p.label} ${formatGradeNumber(p.average)} sur 20`)
        .join(', ')}`}
      className="squared-paper w-full border border-[var(--color-ruling)]"
    >
      {showPassMark && (
        <g>
          <line
            x1="0"
            x2={WIDTH}
            y1={toY(10)}
            y2={toY(10)}
            stroke="var(--color-red-ink)"
            strokeDasharray="4 4"
            opacity="0.6"
          />
          <text x="4" y={toY(10) + 12} fontSize="10" fill="var(--color-red-ink)">
            10
          </text>
        </g>
      )}
      <polyline
        points={plotted.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {plotted.map((p) => (
        <g
          key={p.sequence_id}
          textAnchor="middle"
          fill={p.sequence_id === selectedId ? 'var(--color-red-ink)' : 'var(--color-brand-navy)'}
        >
          <circle cx={p.x} cy={p.y} r={p.sequence_id === selectedId ? 5 : 3.5} />
          <text x={p.x} y={p.y - 9} fontSize="12" fontWeight="700">
            {formatGradeNumber(p.average)}
          </text>
          <text x={p.x} y={HEIGHT - 10} fontSize="11">
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  )
}
