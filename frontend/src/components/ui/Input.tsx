import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  leftIcon?: ReactNode
  rightAction?: ReactNode
}

export function Input({
  label,
  error,
  helperText,
  leftIcon,
  rightAction,
  id,
  className = '',
  ...props
}: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const errorId = `${inputId}-error`

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[var(--color-text)] mb-1"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`w-full py-2.5 text-sm bg-[var(--color-surface)] text-[var(--color-text)] border rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent ${
            leftIcon ? 'pl-10' : 'pl-3'
          } ${rightAction ? 'pr-10' : 'pr-3'} ${
            error ? 'border-[var(--color-danger)]' : 'border-[var(--color-border)]'
          } ${className}`}
          {...props}
        />
        {rightAction && (
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2">{rightAction}</span>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-[var(--color-danger)]">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">{helperText}</p>
      )}
    </div>
  )
}
