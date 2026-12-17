import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js'
import { useEffect, useRef } from 'react'

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
)

export interface ChartDatasetSpec {
  label: string
  data: Array<number | null>
  color?: string
}

export interface ChartJsCanvasProps {
  type: 'line' | 'bar'
  labels: string[]
  datasets: ChartDatasetSpec[]
  yMin?: number
  yMax?: number
  valueSuffix?: string
  ariaLabel: string
}

const DEFAULT_PALETTE = ['#15803d', '#0284c7', '#d97706', '#7c3aed']

export default function ChartJsCanvas({
  type,
  labels,
  datasets,
  yMin,
  yMax,
  valueSuffix = '',
  ariaLabel,
}: ChartJsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)

  useEffect(() => {
    if (isJsdom) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const config: ChartConfiguration<'line' | 'bar', Array<number | null>, string> = {
      type,
      data: {
        labels,
        datasets: datasets.map((ds, index) => {
          const color = ds.color ?? DEFAULT_PALETTE[index % DEFAULT_PALETTE.length]!
          return {
            label: ds.label,
            data: ds.data,
            borderColor: color,
            backgroundColor: type === 'line' ? `${color}22` : color,
            tension: 0.25,
            fill: type === 'line',
            borderWidth: 2,
            pointRadius: type === 'line' ? 4 : undefined,
            spanGaps: true,
          }
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: datasets.length > 1,
            position: 'bottom',
          },
          tooltip: {
            callbacks: {
              label: (item) => {
                const raw = item.parsed.y
                if (raw === null || raw === undefined) return `${item.dataset.label} : —`
                return `${item.dataset.label} : ${raw}${valueSuffix}`
              },
            },
          },
        },
        scales: {
          y: {
            min: yMin,
            max: yMax,
            ticks: {
              callback: (tickValue) => `${tickValue}${valueSuffix}`,
            },
          },
        },
      },
    }

    const chart = new Chart(ctx, config)
    return () => {
      chart.destroy()
    }
  }, [isJsdom, type, labels, datasets, yMin, yMax, valueSuffix])

  if (isJsdom) {
    return (
      <p className="text-xs text-[var(--color-text-muted)] py-4" role="note">
        Le graphique visuel n’est pas rendu en environnement sans canvas. Utilisez le bouton
        « Afficher en tableau » pour consulter les données.
      </p>
    )
  }

  return (
    <div className="h-60 w-full relative">
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
    </div>
  )
}
