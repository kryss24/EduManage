import { useState, type ReactNode } from 'react'

export interface ChartFigureProps {
  title: string
  note?: ReactNode
  columns: string[]
  rows: (string | number)[][]
  emptyMessage: string
  children: ReactNode
}

/** Graphique dessiné sur la page, toujours accompagné de ses données en tableau. */
export function ChartFigure({
  title,
  note,
  columns,
  rows,
  emptyMessage,
  children,
}: ChartFigureProps) {
  const [asTable, setAsTable] = useState(false)

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="font-cursive text-lg leading-loose text-[var(--color-brand-navy)]">
          {title}
        </h2>
        {rows.length > 0 && (
          <button
            type="button"
            aria-label={`${asTable ? 'Afficher le graphique' : 'Afficher en tableau'} : ${title}`}
            onClick={() => setAsTable((value) => !value)}
            className="text-action text-sm text-[var(--color-action)]"
          >
            {asTable ? 'Afficher le graphique' : 'Afficher en tableau'}
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="py-3 text-sm text-[var(--color-text-muted)]">{emptyMessage}</p>
      ) : asTable ? (
        <div
          className="mt-2 overflow-x-auto"
          tabIndex={0}
          role="group"
          aria-label="Tableau défilant"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="border-b border-[var(--color-ruling)] text-xs text-[var(--color-text-muted)]">
              <tr>
                {columns.map((column, i) => (
                  <th
                    key={column}
                    scope="col"
                    className={`py-2 pr-3 font-medium ${i > 0 ? 'text-right' : ''}`}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-ruling)]">
              {rows.map(([head, ...cells]) => (
                <tr key={head}>
                  <th scope="row" className="py-2 pr-3 font-medium">
                    {head}
                  </th>
                  {cells.map((cell, i) => (
                    <td key={columns[i + 1]} className="py-2 pr-3 text-right tabular-nums">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-2">{children}</div>
      )}
      {note && rows.length > 0 && (
        <p className="mt-2 text-xs text-[var(--color-text-muted)]">{note}</p>
      )}
    </section>
  )
}
