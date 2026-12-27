import { useProtectedImage } from './useProtectedImage'

export interface PersonAvatarProps {
  firstName: string
  lastName: string
  photoUrl?: string | null
  size?: 'sm' | 'md' | 'lg'
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-20 h-20 text-xl',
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
        className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-[var(--color-border)] bg-[var(--color-surface-muted)] shrink-0`}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} inline-flex items-center justify-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-semibold shrink-0`}
    >
      {initials}
    </span>
  )
}
