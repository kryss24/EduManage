interface BrandLogoProps {
  compact?: boolean
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="w-9 h-9 bg-[var(--color-primary)] rounded-full flex items-center justify-center shrink-0">
        <svg
          className="w-5 h-5 text-white"
          fill="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
        </svg>
      </div>
      <span
        className={`text-[var(--color-primary)] font-bold tracking-tight ${
          compact ? 'text-lg' : 'text-xl'
        }`}
      >
        EduManage
      </span>
    </div>
  )
}
