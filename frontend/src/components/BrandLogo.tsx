import monogramUrl from '../assets/monogram.webp'

interface BrandLogoProps {
  compact?: boolean
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="h-9 w-12 bg-white rounded-lg flex items-center justify-center shrink-0 p-1">
        <img src={monogramUrl} alt="" width={192} height={107} className="w-full h-auto" />
      </span>
      <span
        className={`font-bold tracking-tight text-[var(--color-brand-navy)] ${
          compact ? 'text-lg' : 'text-xl'
        }`}
      >
        Edu
        <span className="text-[var(--color-accent)]">Manage</span>
      </span>
    </div>
  )
}
