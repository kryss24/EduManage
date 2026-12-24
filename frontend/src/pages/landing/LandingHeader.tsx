import { Link } from 'react-router-dom'
import { BrandLogo } from '../../components/BrandLogo'

interface LandingHeaderProps {
  isAuthenticated: boolean
  primaryDestination: string
  primaryLabel: 'Accéder à mon espace' | 'Tester la démo'
}

export function LandingHeader({
  isAuthenticated,
  primaryDestination,
  primaryLabel,
}: LandingHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link
          to="/"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-lg"
        >
          <BrandLogo />
        </Link>

        <nav
          aria-label="Navigation d’accueil"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--color-text-muted)]"
        >
          <a href="#fonctionnalites" className="hover:text-[var(--color-text)] transition-colors">
            Fonctionnalités
          </a>
          <a href="#roles" className="hover:text-[var(--color-text)] transition-colors">
            Espaces par rôle
          </a>
          <a href="#apercu" className="hover:text-[var(--color-text)] transition-colors">
            Déploiement
          </a>
          <a href="#faq" className="hover:text-[var(--color-text)] transition-colors">
            Questions fréquentes
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          {!isAuthenticated && (
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center px-3.5 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] rounded-lg transition-colors"
            >
              Connexion
            </Link>
          )}
          <Link
            to={primaryDestination}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--color-primary-hover)] text-white hover:bg-[#021d42] transition-colors shadow-xs"
          >
            <span>{primaryLabel}</span>
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 7l5 5m0 0l-5 5m5-5H6"
              />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  )
}
