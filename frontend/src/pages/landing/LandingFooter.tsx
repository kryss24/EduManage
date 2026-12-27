import { Link } from 'react-router-dom'
import logoUrl from '../../assets/logo.webp'
import { LEGAL_PAGES } from '../../features/legal/pages'

export function LandingFooter() {
  return (
    <footer className="border-t border-[#c3cddd] bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-6 text-sm text-[#4b5563] sm:flex-row">
        <div className="flex items-center gap-4">
          <img src={logoUrl} alt="" className="h-9 w-auto" />
          <span>Gestion des écoles primaires</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <Link to="/login" className="hover:underline">
            Connexion
          </Link>
          <a href="#questions" className="hover:underline">
            Questions
          </a>
          {LEGAL_PAGES.map(({ to, label }) => (
            <Link key={to} to={to} className="hover:underline">
              {label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  )
}
