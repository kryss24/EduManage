import { Link } from 'react-router-dom'
import { BrandLogo } from '../../components/BrandLogo'

export function LandingFooter() {
  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--color-text-muted)]">
        <div className="flex items-center gap-3">
          <BrandLogo compact />
          <span>· Plateforme de gestion des établissements scolaires</span>
        </div>
        <div className="flex items-center gap-5">
          <a href="#fonctionnalites" className="hover:text-[var(--color-text)]">
            Fonctionnalités
          </a>
          <a href="#roles" className="hover:text-[var(--color-text)]">
            Rôles
          </a>
          <Link to="/login" className="hover:text-[var(--color-text)] font-medium">
            Connexion
          </Link>
        </div>
      </div>
    </footer>
  )
}
