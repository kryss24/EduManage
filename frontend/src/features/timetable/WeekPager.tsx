import { addDays, mondayOf, weekLabel } from '../../utils/week'

const STEP =
  'min-h-10 cursor-pointer px-3 text-sm font-medium text-[var(--color-primary)] hover:bg-[var(--color-bg)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-primary)]'

interface WeekPagerProps {
  date: string
  lastDay: number
  onChange: (date: string) => void
}

export function WeekPager({ date, lastDay, onChange }: WeekPagerProps) {
  const monday = mondayOf(date)
  return (
    <div className="flex max-w-full items-center divide-x divide-[var(--color-border)] overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
      <button type="button" className={STEP} onClick={() => onChange(addDays(monday, -7))}>
        Précédent
      </button>
      <p aria-live="polite" className="px-3 py-1 text-center text-sm font-medium">
        {weekLabel(monday, addDays(monday, lastDay - 1))}
      </p>
      <button type="button" className={STEP} onClick={() => onChange(addDays(monday, 7))}>
        Suivant
      </button>
    </div>
  )
}
