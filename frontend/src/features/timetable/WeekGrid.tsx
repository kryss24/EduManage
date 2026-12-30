import { Fragment, type ReactNode } from 'react'
import type { PeriodDto } from '../../api/types/timetable'
import { hoursOf } from './lessons'

interface WeekGridProps {
  caption: string
  days: { day: number; label: string }[]
  periods: PeriodDto[]
  renderCell: (day: number, period: PeriodDto) => ReactNode
}

/** Page de cahier : une colonne par jour, une ligne par plage horaire. */
export function WeekGrid({ caption, days, periods, renderCell }: WeekGridProps) {
  return (
    <div className="relative overflow-x-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] print:overflow-visible">
      <table className="w-full min-w-[43rem] table-fixed border-collapse text-left print:min-w-0">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[var(--color-border)] text-sm">
            <th scope="col" className="w-26 px-2.5 py-2.5 font-medium text-[var(--color-text-muted)]">
              Horaire
            </th>
            {days.map(({ day, label }) => (
              <th key={day} scope="col" className="px-2 py-2.5 font-bold text-[var(--color-primary)]">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((period) => (
            <Fragment key={period.id}>
              {period.is_break ? (
                <tr className="border-b border-[var(--color-ruling)] bg-[var(--color-bg)]">
                  <th
                    scope="row"
                    colSpan={days.length + 1}
                    className="px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-muted)]"
                  >
                    {period.name} {hoursOf(period)}
                  </th>
                </tr>
              ) : (
                <tr className="border-b border-[var(--color-ruling)] last:border-b-0">
                  <th
                    scope="row"
                    className="px-2.5 py-3 align-top text-xs font-medium whitespace-nowrap text-[var(--color-text-muted)]"
                  >
                    {hoursOf(period)}
                  </th>
                  {days.map(({ day }) => (
                    <td key={day} className="h-17 border-l border-[var(--color-ruling)] p-0.5 align-top">
                      {renderCell(day, period)}
                    </td>
                  ))}
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
