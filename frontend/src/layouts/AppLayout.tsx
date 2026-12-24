import { lazy, Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { hasFeatureAccess, ROLE_LABELS, useAuth } from '../auth'
import { BrandLogo } from '../components/BrandLogo'
import { NavIcon } from '../components/NavIcon'
import { SuperAdminSchoolSelector } from '../components/SuperAdminSchoolSelector'
import { Alert, Badge } from '../components/ui'
import { resolveApiMode } from '../config/env'
import { getDefaultHomeRoute, getVisibleNavItems } from '../config/navigation'
import { useAcademicContext } from '../features/academics/academicContextStore'

const MockControlPanel =
  (import.meta.env.DEV || import.meta.env.MODE === 'demo') && resolveApiMode() === 'mock'
    ? lazy(() =>
        import('../components/dev/MockControlPanel').then((m) => ({
          default: m.MockControlPanel,
        })),
      )
    : null

export function AppLayout() {
  const { user, school, permissions, logout } = useAuth()
  const { activeYear, currentSequence, isEnabled: academicEnabled, isLoading: academicLoading } =
    useAcademicContext()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  const navItems = getVisibleNavItems(user?.role, permissions)
  const isAdmin = hasFeatureAccess(permissions, 'classrooms', 'A')

  const handleLogout = async () => {
    setUserMenuOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  const initials = user
    ? `${user.first_name.charAt(0)}${user.last_name.charAt(0)}`.toUpperCase()
    : 'ED'

  const contextLabel = activeYear
    ? currentSequence
      ? `Année ${activeYear.label} · Séquence ${currentSequence.number}`
      : `Année ${activeYear.label} · Hors séquence`
    : null

  return (
    <div className="h-screen supports-[height:100dvh]:h-dvh bg-[var(--color-bg)] flex flex-col overflow-hidden">
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-border)] h-16 shrink-0 flex items-center justify-between px-3 sm:px-6 sticky top-0 z-40 gap-2 sm:gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((open) => !open)}
            className="p-2 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] lg:hidden"
            aria-label={sidebarOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={sidebarOpen}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
          <Link to={user ? getDefaultHomeRoute(user.role) : '/login'}>
            <BrandLogo />
          </Link>
          {school && (
            <span className="hidden md:inline-block text-xs font-medium text-[var(--color-text-muted)] border-l border-[var(--color-border)] pl-3 truncate max-w-48">
              {school.name}
            </span>
          )}
          {contextLabel && (
            <Badge variant="success" className="hidden xl:inline-flex">
              {contextLabel}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          <SuperAdminSchoolSelector />

          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((open) => !open)}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--color-surface-muted)] transition-colors"
              aria-expanded={userMenuOpen}
              aria-label="Menu utilisateur"
            >
              <div className="text-right hidden sm:block min-w-0">
                <p className="text-sm font-medium text-[var(--color-text)] truncate max-w-36">
                  {user ? `${user.first_name} ${user.last_name}` : 'Utilisateur'}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {user ? ROLE_LABELS[user.role] : ''}
                </p>
              </div>
              <div className="w-9 h-9 bg-[var(--color-primary-light)] text-[var(--color-primary-hover)] rounded-full flex items-center justify-center font-bold text-xs">
                {initials}
              </div>
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl shadow-lg py-1 z-50">
                <div className="px-4 py-2 border-b border-[var(--color-border)]">
                  <p className="text-xs font-medium text-[var(--color-text)] truncate">
                    {user?.email}
                  </p>
                </div>
                <Link
                  to="/settings"
                  onClick={() => setUserMenuOpen(false)}
                  className="block px-4 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                >
                  Profil et sécurité
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full text-left px-4 py-2 text-sm text-[var(--color-danger)] hover:bg-[var(--color-surface-muted)]"
                >
                  Se déconnecter
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/30 z-30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={`${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } lg:translate-x-0 fixed top-16 bottom-0 left-0 lg:static z-30 w-60 shrink-0 bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col justify-between overflow-hidden transition-transform duration-200`}
        >
          <nav aria-label="Navigation principale" className="p-3 space-y-1 flex-1 min-h-0 overflow-y-auto">
            {navItems.map((item) => (
              <NavLink
                key={item.id}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)]'
                      : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]'
                  }`
                }
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="p-3 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-danger)] transition-colors"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
              <span>Déconnexion</span>
            </button>
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 space-y-4">
          {academicEnabled && !academicLoading && !activeYear && (
            <Alert variant="warning" title="Aucune année scolaire active">
              Aucune année scolaire n’est activée pour cet établissement.{' '}
              {isAdmin && (
                <Link to="/settings?tab=general" className="font-semibold underline">
                  Configurer le calendrier scolaire
                </Link>
              )}
            </Alert>
          )}
          <Outlet />
        </main>
      </div>

      {MockControlPanel && (
        <Suspense fallback={null}>
          <MockControlPanel />
        </Suspense>
      )}
    </div>
  )
}
