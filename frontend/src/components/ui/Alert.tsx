import type { ReactNode } from 'react'

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger'

export interface AlertProps {
  variant?: AlertVariant
  title?: string
  children: ReactNode
  className?: string
  onClose?: () => void
}

const ALERT_CLASSES: Record<AlertVariant, string> = {
  info: 'bg-[var(--color-info-light)] border-blue-200 text-blue-900',
  success: 'bg-[var(--color-primary-light)] border-green-200 text-green-900',
  warning: 'bg-[var(--color-warning-light)] border-amber-200 text-amber-900',
  danger: 'bg-[var(--color-danger-light)] border-red-200 text-red-900',
}

export function Alert({
  variant = 'info',
  title,
  children,
  className = '',
  onClose,
}: AlertProps) {
  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={`p-3.5 border rounded-lg text-sm flex items-start justify-between gap-3 ${ALERT_CLASSES[variant]} ${className}`}
    >
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le message"
          className="shrink-0 text-xs font-medium opacity-75 hover:opacity-100 underline"
        >
          Fermer
        </button>
      )}
    </div>
  )
}
