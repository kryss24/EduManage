import { Link } from 'react-router-dom'

export interface DemoTarget {
  to: string
  label: 'Accéder à mon espace' | 'Tester la démo' | 'Se connecter'
}

export function DemoLink({ target, compact = false }: { target: DemoTarget; compact?: boolean }) {
  return (
    <Link
      to={target.to}
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-[var(--color-primary)] font-semibold text-white transition-colors hover:bg-[var(--color-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] ${
        compact ? 'px-4 py-2 text-sm' : 'px-6 py-3 text-base'
      }`}
    >
      {target.label}
    </Link>
  )
}
