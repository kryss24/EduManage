import { monthName } from '../../utils/months'
import { FILTER } from '../attendance/format'
import { recentMonths } from './format'

interface Props {
  month: string
  onChange: (month: string) => void
}

export function MonthSelect({ month, onChange }: Props) {
  const months = recentMonths()
  return (
    <select
      aria-label="Mois"
      value={month}
      onChange={(event) => onChange(event.target.value)}
      className={`${FILTER} font-medium`}
    >
      {(months.includes(month) ? months : [month, ...months]).map((value) => (
        <option key={value} value={value}>
          {monthName(value, true)}
        </option>
      ))}
    </select>
  )
}
