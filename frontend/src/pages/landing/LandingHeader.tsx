import { Link } from 'react-router-dom'
import logoUrl from '../../assets/logo.webp'
import { DemoLink, type DemoTarget } from './DemoLink'

const LINKS = [
  ['#fonctionnalites', 'Ce que fait EduManage'],
  ['#pour-qui', 'Pour qui ?'],
  ['#rentree', 'La rentrée en 3 étapes'],
  ['#questions', 'Questions'],
] as const

export function LandingHeader({
  showLogin,
  target,
}: {
  /** Inutile dans la vraie version : le bouton principal mène déjà à la connexion. */
  showLogin: boolean
  target: DemoTarget
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#c3cddd] bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="shrink-0 rounded focus-visible:outline-2">
          <img src={logoUrl} alt="EduManage" className="h-10 w-auto sm:h-12" />
        </Link>
        <nav
          aria-label="Navigation d’accueil"
          className="hidden items-center gap-7 text-[0.95rem] text-[#374151] lg:flex"
        >
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} className="hover:text-[var(--color-primary)] hover:underline">
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-4 sm:gap-5">
          {showLogin && (
            <Link
              to="/login"
              className="text-sm font-semibold text-[var(--color-brand-navy)] hover:underline"
            >
              Connexion
            </Link>
          )}
          <DemoLink target={target} compact />
        </div>
      </div>
    </header>
  )
}
