import { FILTER } from './format'

export function DayField({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      Jour
      <input
        type="date"
        value={date}
        onChange={(event) => onChange(event.target.value)}
        className={FILTER}
      />
    </label>
  )
}
