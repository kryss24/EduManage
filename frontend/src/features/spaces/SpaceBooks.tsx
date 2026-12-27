import type { PostSummaryDto, SpacesResponseDto } from '../../api/types/spaces'
import { POST_COVERS, POST_LABELS } from './posts'

const list = new Intl.ListFormat('fr')

function childrenText(children: { first_name: string; classroom_name: string }[]) {
  if (children.length === 0) return 'Aucun enfant relié pour le moment'
  const names = children.map((c) => `${c.first_name}, ${c.classroom_name}`)
  return `${names.length > 1 ? 'Vos enfants' : 'Votre enfant'} : ${list.format(names)}`
}

const BOOK =
  'group relative flex w-full text-left border transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-primary)] motion-reduce:transform-none'

function LastOpened() {
  return (
    <span className="absolute -top-4 right-5 rounded-full border border-[#a9b8cf] bg-[var(--color-surface)] px-3 py-1.5 text-xs leading-4 font-medium">
      Dernier espace ouvert
    </span>
  )
}

function OpenAction({ label }: { label: string }) {
  return (
    <span className="mt-auto flex justify-between pt-8 text-sm font-medium text-[var(--color-brand-navy)] group-hover:underline">
      {label}
      <span aria-hidden="true">→</span>
    </span>
  )
}

interface BookProps {
  isLast: boolean
  isBusy: boolean
  onOpen: () => void
}

/** Carnet de correspondance : souple, plus étroit que les registres. */
export function ParentBook({
  space,
  isLast,
  isBusy,
  onOpen,
}: BookProps & { space: NonNullable<SpacesResponseDto['parent']> }) {
  return (
    <button
      type="button"
      disabled={isBusy}
      onClick={onOpen}
      aria-label="Ouvrir le carnet : Espace parent"
      className={`${BOOK} flex-col rounded-2xl border-[#a9b8cf] bg-[#eff4ff] p-5 sm:p-6`}
    >
      {isLast && <LastOpened />}
      <span className="mb-4 text-xs font-medium tracking-wide text-[var(--color-primary)] uppercase">
        Carnet de correspondance
      </span>
      <span className="register-label block w-full rounded-lg border border-[#a9b8cf] px-5 pt-3 pb-4">
        <span className="block text-lg leading-7 font-semibold text-[var(--color-brand-navy)]">
          Espace parent
        </span>
        <span className="block text-sm leading-7 break-words">{childrenText(space.children)}</span>
        {space.unread_count > 0 && (
          <span className="block text-sm leading-7 text-[#853300]">
            {space.unread_count > 1
              ? `${space.unread_count} notifications non lues`
              : 'Une notification non lue'}
          </span>
        )}
      </span>
      <OpenAction label="Ouvrir le carnet" />
    </button>
  )
}

/** Registre de travail, à plat : un par rôle et par école. */
export function PostRegister({
  post: { role, school, classrooms },
  isLast,
  isBusy,
  onOpen,
}: BookProps & { post: PostSummaryDto }) {
  const { cover, spine } = POST_COVERS[role]
  const place = [school.name, ...(classrooms.length > 0 ? [classrooms.join(', ')] : [])].join(' · ')
  return (
    <button
      type="button"
      disabled={isBusy}
      onClick={onOpen}
      aria-label={`Ouvrir le poste : ${POST_LABELS[role]}, ${school.name}`}
      className={`${BOOK} overflow-hidden rounded-lg border-transparent`}
      style={{ backgroundColor: cover }}
    >
      <span aria-hidden="true" className="w-4 shrink-0 sm:w-5" style={{ backgroundColor: spine }} />
      <span className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-6 sm:p-4 sm:pr-6">
        <span className="register-label block min-w-0 flex-1 rounded border border-[#a9b8cf] px-4 py-2">
          <span className="flex flex-wrap items-center gap-x-3 text-lg leading-7 font-semibold text-[var(--color-brand-navy)]">
            {POST_LABELS[role]}
            {isLast && (
              <span className="rounded-full border border-[#a9b8cf] bg-[#eff4ff] px-3 text-xs leading-5 font-medium text-[var(--color-primary)]">
                Dernier poste ouvert
              </span>
            )}
          </span>
          <span className="block text-sm leading-7 break-words">{place}</span>
        </span>
        <span className="shrink-0 self-end text-sm font-medium text-white group-hover:underline sm:self-auto">
          Ouvrir <span aria-hidden="true">→</span>
        </span>
      </span>
    </button>
  )
}
