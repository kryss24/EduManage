import { Button } from './Button'

export interface PaginationBarProps {
  page: number
  pageSize: number
  totalCount: number
  onPageChange: (nextPage: number) => void
  hasNext: boolean
  hasPrevious: boolean
}

export function PaginationBar({
  page,
  pageSize,
  totalCount,
  onPageChange,
  hasNext,
  hasPrevious,
}: PaginationBarProps) {
  if (totalCount === 0) return null

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const start = (page - 1) * pageSize + 1
  const end = Math.min(totalCount, page * pageSize)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[var(--color-border)] bg-[var(--color-surface)] text-xs text-[var(--color-text-muted)]">
      <p>
        Affichage de <strong className="text-[var(--color-text)]">{start}</strong> à{' '}
        <strong className="text-[var(--color-text)]">{end}</strong> sur{' '}
        <strong className="text-[var(--color-text)]">{totalCount}</strong> résultat
        {totalCount > 1 ? 's' : ''}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!hasPrevious || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Précédent
        </Button>
        <span className="px-2 font-medium text-[var(--color-text)]" aria-live="polite">
          Page {page} / {totalPages}
        </span>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!hasNext || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Suivant
        </Button>
      </div>
    </div>
  )
}
