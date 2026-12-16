import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ROLE_LABELS, useAuth } from '../auth'
import { getDefaultHomeRoute, getVisibleNavItems } from '../config/navigation'
import type { UserRole } from '../types/auth'
import { BrandLogo } from '../components/BrandLogo'
import { NavIcon } from '../components/NavIcon'
import { Badge } from '../components/ui'

const DEMO_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'TEACHER',
  'CASHIER',
  'PARENT',
]

export function AppLayout() {
  const { user, school, permissions, isMockMode, loginAsRole, logout } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  const navItems = getVisibleNavItems(user?.role, permissions)

  const handleLogout = () => {
    setUserMenuOpen(false)
    logout()
    navigate('/login', { replace: true })
  }

  const handleRoleSwitch = (nextRole: UserRole) => {
    loginAsRole(nextRole)
    navigate(getDefaultHomeRoute(nextRole), { replace: true })
  }

  const initials = user
    ? `${user.first_name.charAt(0)}${user.last_name.charAt(0)}`.toUpperCase()
    : 'ED'

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col">
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-border)] h-16 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-40">
        <div className="flex items-center gap-3">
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
            <span className="hidden md:inline-block text-xs font-medium text-[var(--color-text-muted)] border-l border-[var(--color-border)] pl-3">
              {school.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {isMockMode && user && (
            <label className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
              <span>Rôle démo :</span>
              <select
                aria-label="Sélecteur de rôle de test"
                value={user.role}
                onChange={(event) => handleRoleSwitch(event.target.value as UserRole)}
                className="border border-[var(--color-border)] rounded-md px-2 py-1 text-xs bg-[var(--color-surface)] text-[var(--color-text)]"
              >
                {DEMO_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((open) => !open)}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--color-surface-muted)] transition-colors"
              aria-expanded={userMenuOpen}
              aria-label="Menu utilisateur"
            >
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-[var(--color-text)]">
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
                  {isMockMode && (
                    <Badge variant="warning" className="mt-1">
                      Mode démo
                    </Badge>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2 text-sm text-[var(--color-danger)] hover:bg-[var(--color-surface-muted)]"
                >
                  Se déconnecter
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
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
          } lg:translate-x-0 fixed lg:static inset-y-16 left-0 z-30 w-60 bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col justify-between transition-transform duration-200`}
        >
          <nav aria-label="Navigation principale" className="p-3 space-y-1 overflow-y-auto">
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
              onClick={handleLogout}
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

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
