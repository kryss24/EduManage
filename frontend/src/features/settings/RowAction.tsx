import type { ButtonHTMLAttributes } from 'react'

/** Action d'une ligne de liste : un lien discret, pour laisser le contenu au premier plan. */
export function RowAction({
  danger = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`text-action min-h-10 disabled:cursor-not-allowed disabled:text-[var(--color-text-muted)] disabled:no-underline ${
        danger ? 'text-[var(--color-danger)]' : 'text-[var(--color-action)]'
      }`}
    />
  )
}
