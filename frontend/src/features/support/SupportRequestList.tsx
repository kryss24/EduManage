import type { SupportRequestDto } from '../../api/types/support'
import { formatShortDay } from './labels'

export function SupportRequestList({
  requests,
  selectedId,
  onSelect,
}: {
  requests: SupportRequestDto[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  return (
    <ul aria-label="Demandes" className="divide-y divide-[var(--color-ruling)]">
      {requests.map((request) => (
        <li key={request.id}>
          <button
            type="button"
            aria-current={request.id === selectedId ? 'true' : undefined}
            onClick={() => onSelect(request.id)}
            className={`block w-full cursor-pointer px-3 py-3.5 text-left text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
              request.id === selectedId
                ? 'lg:bg-[var(--color-primary-light)]/60'
                : 'hover:bg-[var(--color-primary-light)]/30'
            }`}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 font-bold break-words text-[var(--color-brand-navy)]">
                {request.subject}
              </span>
              <time
                dateTime={request.updated_at}
                className="shrink-0 text-xs text-[var(--color-text-muted)]"
              >
                {formatShortDay(request.updated_at)}
              </time>
            </span>
            <span className="mt-0.5 block">
              {request.parent_name}
              {request.student_name && ` · pour ${request.student_name}`}
            </span>
            <span className="mt-1 block truncate text-[#4b5563]">{request.last_message}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
