import { useProtectedImage } from './useProtectedImage'

export interface PersonAvatarProps {
  firstName: string
  lastName: string
  photoUrl?: string | null
  /** `card` : carré, pour comparer un visage à une photo */
  size?: 'sm' | 'md' | 'lg' | 'card'
}

const SIZE_CLASSES: Record<NonNullable<PersonAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs rounded-full',
  md: 'w-12 h-12 text-sm rounded-full',
  lg: 'w-20 h-20 text-xl rounded-full',
  card: 'w-16 h-16 text-xl rounded-lg',
}

export function PersonAvatar({
  firstName,
  lastName,
  photoUrl,
  size = 'sm',
}: PersonAvatarProps) {
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?'

  const source = useProtectedImage(photoUrl)

  if (source) {
    return (
      <img
        src={source}
        alt={`Photo de ${firstName} ${lastName}`}
        className={`${SIZE_CLASSES[size]} object-cover border border-[var(--color-border)] bg-[var(--color-surface-muted)] shrink-0`}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} inline-flex items-center justify-center bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-semibold shrink-0`}
    >
      {initials}
    </span>
  )
}
