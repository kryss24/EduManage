import type { SupportSide } from '../../api/resources/support'
import type { SupportMessageDto, SupportThreadDto } from '../../api/types/support'
import { formatDay, formatMoment, satisfiedAt } from './labels'

function authorOf(message: SupportMessageDto, thread: SupportThreadDto, side: SupportSide) {
  if (side === 'parent') return message.from_school ? 'L’école' : 'Vous'
  return message.from_school ? `L’école, par ${message.author_name}` : thread.parent_name
}

/** Messages du plus ancien au plus récent, écrits comme dans un carnet de correspondance. */
export function SupportMessages({ thread, side }: { thread: SupportThreadDto; side: SupportSide }) {
  return (
    <ol aria-label="Messages" className="divide-y divide-[var(--color-ruling)]">
      {thread.messages.map((message) => (
        <li
          key={message.id}
          className={`py-3.5 ${message.from_school ? 'pl-4 text-[var(--color-brand-navy)] sm:pl-6' : ''}`}
        >
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-cursive text-base leading-loose">
              {authorOf(message, thread, side)}
            </span>
            <time dateTime={message.created_at} className="text-xs text-[var(--color-text-muted)]">
              {formatMoment(message.created_at)}
            </time>
          </p>
          <p className="mt-1 text-sm leading-6 break-words whitespace-pre-line">{message.body}</p>
        </li>
      ))}
    </ol>
  )
}

const PARTIES: Record<SupportSide, Record<SupportSide, string>> = {
  parent: { school: 'L’école', parent: 'Vous' },
  school: { school: 'École', parent: 'Parent' },
}

/** Les deux signatures nécessaires pour clore l'échange. */
export function SupportAgreements({
  thread,
  side,
}: {
  thread: SupportThreadDto
  side: SupportSide
}) {
  return (
    <ul
      aria-label="Accords"
      className="space-y-1.5 border-y border-[var(--color-ruling)] py-3 text-sm"
    >
      {(['school', 'parent'] as const).map((party) => {
        const date = satisfiedAt(thread, party)
        return (
          <li key={party} className="flex items-center gap-2">
            <span className="font-medium">{PARTIES[side][party]} :</span>
            <span className={date ? '' : 'text-[var(--color-text-muted)]'}>
              {date ? `réglé le ${formatDay(date)}` : 'pas encore réglé'}
            </span>
            {date && (
              <svg
                aria-hidden="true"
                viewBox="0 0 18 16"
                className="h-4 w-4.5 text-[var(--color-brand-navy)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M2 9.5C4.2 11.2 5.8 13.5 6.5 14C8.2 10.5 12.5 4.2 16.5 1.5" />
              </svg>
            )}
          </li>
        )
      })}
    </ul>
  )
}
