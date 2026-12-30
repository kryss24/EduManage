import type { AbsenceState } from '../../api/types/attendance'

const LOOKS: Record<AbsenceState, string> = {
  TO_JUSTIFY: 'bg-[#ffdbcb] text-[#6b2a05]',
  PENDING: 'bg-[var(--color-primary-light)] text-[var(--color-primary)]',
  ACCEPTED: 'bg-[#d8e2ff] text-[#003472]',
  REFUSED: 'bg-[var(--color-danger-light)] text-[#991b1b]',
}

export function StatePill({ state, children }: { state: AbsenceState; children: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${LOOKS[state]}`}
    >
      {children}
    </span>
  )
}
