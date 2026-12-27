import type { SpacesResponseDto } from '../../api/types/spaces'

const list = new Intl.ListFormat('fr')

function childrenText(children: { first_name: string; classroom_name: string }[]) {
  if (children.length === 0) return 'Aucun enfant relié pour le moment'
  const names = children.map((c) => `${c.first_name}, ${c.classroom_name}`)
  return `${names.length > 1 ? 'Vos enfants' : 'Votre enfant'} : ${list.format(names)}`
}

function schoolsText(names: string[]) {
  if (names.length === 0) return 'Aucune école ne vous donne accès pour le moment'
  return `${names.length > 1 ? 'Vos écoles' : 'Votre école'} : ${list.format(names)}`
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

/** Carnet de correspondance : souple, plus petit que le registre. */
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
      className={`${BOOK} min-h-55 flex-col rounded-2xl border-[#a9b8cf] bg-[#eff4ff] p-5 sm:p-6 md:min-h-65`}
    >
      {isLast && <LastOpened />}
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

/** Registre d'enseignant : couverture rigide et dos foncé. */
export function TeacherBook({
  space,
  isLast,
  isBusy,
  onOpen,
}: BookProps & { space: NonNullable<SpacesResponseDto['teacher']> }) {
  return (
    <button
      type="button"
      disabled={isBusy}
      onClick={onOpen}
      aria-label="Ouvrir le registre : Espace enseignant"
      className={`${BOOK} min-h-55 rounded-r-xl border-[#8ea6d3] bg-[#d8e2ff] md:min-h-74`}
    >
      {isLast && <LastOpened />}
      <span aria-hidden="true" className="w-4 shrink-0 bg-[var(--color-brand-navy)]" />
      <span className="flex min-w-0 flex-1 flex-col p-5 pt-7 sm:p-6 sm:pt-8">
        <span className="register-label block rounded border border-[#a9b8cf] px-5 pt-3 pb-4">
          <span className="block text-lg leading-7 font-semibold text-[var(--color-brand-navy)]">
            Espace enseignant
          </span>
          <span className="block text-sm leading-7 break-words">{schoolsText(space.schools)}</span>
        </span>
        <OpenAction label="Ouvrir le registre" />
      </span>
    </button>
  )
}
