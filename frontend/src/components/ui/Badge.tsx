import type { ReactNode } from 'react'

export type BadgeVariant = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

export interface BadgeProps {
  variant?: BadgeVariant
  children: ReactNode
  className?: string
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-gray-100 text-gray-700',
  success: 'bg-[var(--color-primary-light)] text-[var(--color-primary-hover)]',
  warning: 'bg-[var(--color-warning-light)] text-amber-800',
  danger: 'bg-[var(--color-danger-light)] text-red-800',
  info: 'bg-[var(--color-info-light)] text-blue-800',
}

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 px-2.5 py-0.5 rounded-full text-xs font-medium ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  )
}
