import { lazy, Suspense, useState } from 'react'
import { Alert } from './Alert'
import { Badge } from './Badge'
import { Button } from './Button'
import { Card, CardContent, CardHeader, CardTitle } from './Card'
import type { ChartDatasetSpec } from './ChartJsCanvas'

const LazyChartJsCanvas = lazy(() => import('./ChartJsCanvas'))

export interface ChartCardProps {
  title: string
  subtitle?: string
  badgeLabel?: string
  type: 'line' | 'bar'
  labels: string[]
  datasets: ChartDatasetSpec[]
  yMin?: number
  yMax?: number
  valueSuffix?: string
  isLoading?: boolean
  isError?: boolean
  errorMessage?: string
  emptyMessage?: string
  ariaLabel?: string
  defaultView?: 'chart' | 'table'
}

export function ChartCard({
  title,
  subtitle,
  badgeLabel,
  type,
  labels,
  datasets,
  yMin,
  yMax,
  valueSuffix = '',
  isLoading = false,
  isError = false,
  errorMessage = 'Impossible de charger les données du graphique.',
  emptyMessage = 'Aucune donnée disponible pour afficher ce graphique.',
  ariaLabel,
  defaultView = 'chart',
}: ChartCardProps) {
  const [viewMode, setViewMode] = useState<'chart' | 'table'>(defaultView)

  const hasData =
    labels.length > 0 && datasets.some((ds) => ds.data.some((val) => val !== null && val !== undefined))

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{title}</CardTitle>
            {badgeLabel && <Badge variant="info">{badgeLabel}</Badge>}
          </div>
          {subtitle && (
            <p className="text-xs text-[var(--color-text-muted)] mt-1">{subtitle}</p>
          )}
        </div>

        {hasData && !isLoading && !isError && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-pressed={viewMode === 'table'}
            onClick={() => setViewMode((prev) => (prev === 'chart' ? 'table' : 'chart'))}
          >
            {viewMode === 'chart' ? 'Afficher en tableau' : 'Afficher le graphique'}
          </Button>
        )}
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <p className="text-sm text-[var(--color-text-muted)] py-6" role="status">
            Chargement des données...
          </p>
        ) : isError ? (
          <Alert variant="danger">{errorMessage}</Alert>
        ) : !hasData ? (
          <p className="text-sm text-[var(--color-text-muted)] py-4">{emptyMessage}</p>
        ) : viewMode === 'chart' ? (
          <Suspense
            fallback={
              <p className="text-sm text-[var(--color-text-muted)] py-6" role="status">
                Chargement du graphique...
              </p>
            }
          >
            <LazyChartJsCanvas
              type={type}
              labels={labels}
              datasets={datasets}
              yMin={yMin}
              yMax={yMax}
              valueSuffix={valueSuffix}
              ariaLabel={ariaLabel ?? title}
            />
          </Suspense>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="group" aria-label="Tableau défilant">
            <table className="w-full text-sm text-left">
              <caption className="sr-only">{title}</caption>
              <thead className="text-xs uppercase text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                <tr>
                  <th scope="col" className="py-2 pr-4">
                    Période
                  </th>
                  {datasets.map((ds) => (
                    <th key={ds.label} scope="col" className="py-2 pr-4 text-right">
                      {ds.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {labels.map((label, idx) => (
                  <tr key={label}>
                    <th scope="row" className="py-2 pr-4 font-medium text-[var(--color-text)]">
                      {label}
                    </th>
                    {datasets.map((ds) => {
                      const val = ds.data[idx]
                      return (
                        <td key={ds.label} className="py-2 pr-4 text-right text-[var(--color-text)]">
                          {val === null || val === undefined
                            ? '—'
                            : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(val)}${valueSuffix}`}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
