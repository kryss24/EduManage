import { Link } from 'react-router-dom'
import { HeroPreview } from './HeroPreview'

interface HeroSectionProps {
  primaryDestination: string
  isAuthenticated: boolean
}

export function HeroSection({ primaryDestination, isAuthenticated }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden border-b border-[var(--color-border)] bg-gradient-to-b from-[var(--color-surface)] to-[var(--color-bg)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary-light)] text-[#032b61] text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-[var(--color-primary)]" aria-hidden="true" />
            <span>Gestion scolaire tout-en-un · Établissements primaires &amp; secondaires</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--color-text)] leading-[1.12]">
            Pilotez votre établissement scolaire avec{' '}
            <span className="text-[var(--color-primary-hover)]">clarté et sérénité</span>.
          </h1>

          <p className="text-base sm:text-lg text-[var(--color-text-muted)] max-w-2xl leading-relaxed">
            Inscriptions, notes et bulletins PDF, encaissements de pensions en FCFA, salaires
            enseignants et portail parent mobile : EduManage réunit toute la vie scolaire dans une
            interface rapide, structurée et sécurisée.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={primaryDestination}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-semibold bg-[var(--color-primary-hover)] text-white hover:bg-[#021d42] transition-all shadow-sm"
            >
              <span>
                {isAuthenticated ? 'Ouvrir mon tableau de bord' : 'Lancer la démo interactive'}
              </span>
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
            <a
              href="#fonctionnalites"
              className="inline-flex items-center justify-center px-5 py-3 rounded-xl text-sm sm:text-base font-medium border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-muted)] transition-colors"
            >
              Explorer les modules
            </a>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[var(--color-border)]">
            <div>
              <dt className="text-xs text-[var(--color-text-muted)]">Espaces dédiés</dt>
              <dd className="text-lg font-bold text-[var(--color-text)]">5 rôles</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--color-text-muted)]">Devise native</dt>
              <dd className="text-lg font-bold text-[var(--color-text)]">FCFA entier</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--color-text-muted)]">Documents</dt>
              <dd className="text-lg font-bold text-[var(--color-text)]">PDF &amp; Excel</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--color-text-muted)]">Portail parent</dt>
              <dd className="text-lg font-bold text-[var(--color-text)]">Mobile 360 px</dd>
            </div>
          </dl>
        </div>

        {/* Aperçu visuel produit */}
        <HeroPreview />
      </div>
    </section>
  )
}
