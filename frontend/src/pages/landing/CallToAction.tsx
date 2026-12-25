import { Link } from 'react-router-dom'

interface CallToActionProps {
  primaryDestination: string
  primaryLabel: 'Accéder à mon espace' | 'Tester la démo'
}

export function CallToAction({ primaryDestination, primaryLabel }: CallToActionProps) {
  return (
    <section className="py-14 bg-[var(--color-surface)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="rounded-2xl bg-[#032b61] text-white p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-bold">
              Prêt à moderniser la gestion de votre école ?
            </h2>
            <p className="text-sm sm:text-base text-blue-100">
              Accédez dès maintenant à l’environnement de démonstration complet avec données
              réalistes et tous les profils utilisateurs.
            </p>
          </div>
          <Link
            to={primaryDestination}
            className="shrink-0 inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-white text-[#032b61] hover:bg-blue-50 transition-colors"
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
    </section>
  )
}
