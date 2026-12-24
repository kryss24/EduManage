import { lazy, Suspense, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { hasFeatureAccess, ROLE_LABELS, useAuth } from '../auth'
import logoUrl from '../assets/logo.webp'
import { OfflineBanner } from '../components/OfflineBanner'
import { PageOutlet } from '../components/PageOutlet'
import { SuperAdminSchoolSelector } from '../components/SuperAdminSchoolSelector'
import { Alert, Button, Modal } from '../components/ui'
import { resolveApiMode } from '../config/env'
import { getDefaultHomeRoute, getVisibleNavItems, type NavSection } from '../config/navigation'
import { useAcademicContext } from '../features/academics/academicContextStore'
import { countPending, listGrids } from '../features/offline/db'
import { InstallAppButton } from '../pwa/InstallAppButton'

const MockControlPanel =
  (import.meta.env.DEV || import.meta.env.MODE === 'demo') && resolveApiMode() === 'mock'
    ? lazy(() =>
        import('../components/dev/MockControlPanel').then((m) => ({
          default: m.MockControlPanel,
        })),
      )
    : null

const NAV_SECTIONS: NavSection[] = ['Pilotage', 'Scolarité', 'Administration']

const SIDEBAR_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-accent)]'

export function AppLayout() {
  const { user, school, permissions, logout } = useAuth()
  const { activeYear, currentSequence, isEnabled: academicEnabled, isLoading: academicLoading } =
    useAcademicContext()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  /** Notes qui seraient perdues ; `null` : pas de confirmation en cours. */
  const [pendingGrades, setPendingGrades] = useState<number | null>(null)

  const navItems = getVisibleNavItems(user?.role, permissions)
  const navSections = NAV_SECTIONS.map((section) => ({
    section,
    items: navItems.filter((item) => item.section === section),
  })).filter(({ items }) => items.length > 0)
  const isAdmin = hasFeatureAccess(permissions, 'classrooms', 'A')

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  // Lu au moment du clic : une note vient peut-être d'être gardée sur l'appareil
  const requestLogout = async () => {
    const grids = user ? await listGrids(user.id).catch(() => []) : []
    const pending = grids.reduce((sum, grid) => sum + countPending(grid), 0)
    if (pending > 0) setPendingGrades(pending)
    else await handleLogout()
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
    <div className="h-screen supports-[height:100dvh]:h-dvh bg-[var(--color-bg)] flex overflow-hidden">
      <aside
        className={`${
          sidebarOpen ? 'translate-x-0' : 'max-lg:invisible -translate-x-full'
        } lg:translate-x-0 fixed inset-y-0 left-0 lg:static z-50 lg:z-auto w-71 shrink-0 flex transition-[translate,visibility] duration-200`}
      >
        <div className="notebook-page flex-1 min-w-0 flex flex-col">
          <Link
            to={user ? getDefaultHomeRoute(user.role) : '/login'}
            onClick={() => setSidebarOpen(false)}
            className={`shrink-0 h-33 pl-10 flex items-center bg-[var(--color-surface)] ${SIDEBAR_FOCUS}`}
          >
            <img src={logoUrl} alt="EduManage" width={440} height={232} className="w-40 h-auto" />
          </Link>

          <nav
            aria-label="Navigation principale"
            className="notebook-lines flex-1 min-h-0 overflow-y-auto"
          >
            {navSections.map(({ section, items }) => (
              <div key={section}>
                <p className="font-cursive h-11 pl-10 flex items-end pb-1 text-[15px] leading-none text-[var(--color-primary)]">
                  {section}
                </p>
                {items.map((item) => (
                  <NavLink
                    key={item.id}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={`group h-11 pl-10 pr-3 flex items-end pb-1.5 text-base text-[var(--color-brand-navy)] ${SIDEBAR_FOCUS}`}
                  >
                    {({ isActive }) => (
                      <span
                        className={
                          isActive
                            ? 'highlighter font-bold'
                            : 'group-hover:underline decoration-[var(--color-accent)] decoration-2 underline-offset-4'
                        }
                      >
                        {item.label}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          <InstallAppButton
            className={`shrink-0 h-12 pl-10 text-left text-sm text-[var(--color-action)] hover:underline border-t border-[var(--color-ruling)] ${SIDEBAR_FOCUS}`}
          />
          <button
            type="button"
            onClick={() => void requestLogout()}
            className={`shrink-0 h-14 pl-10 text-left text-base text-[var(--color-text-muted)] hover:text-[var(--color-danger)] border-t border-[var(--color-ruling)] transition-colors ${SIDEBAR_FOCUS}`}
          >
            Déconnexion
          </button>
        </div>
        <div className="notebook-spiral w-7 shrink-0" aria-hidden="true" />
      </aside>

      <Modal
        isOpen={pendingGrades !== null}
        onClose={() => setPendingGrades(null)}
        title="Notes pas encore envoyées"
      >
        <p className="text-sm">
          {(pendingGrades ?? 0) > 1
            ? `${pendingGrades} notes sont gardées sur cet appareil et seront effacées si vous vous déconnectez.`
            : 'Une note est gardée sur cet appareil et sera effacée si vous vous déconnectez.'}{' '}
          Retrouvez du réseau et synchronisez avant de partir.
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingGrades(null)}>
            Rester connecté
          </Button>
          <Button variant="danger" onClick={() => void handleLogout()}>
            Effacer et se déconnecter
          </Button>
        </div>
      </Modal>

      <div className="flex flex-1 flex-col min-w-0 min-h-0">
        <header className="bg-[var(--color-bg)] border-b border-[var(--color-ruling)] h-16 shrink-0 flex items-center justify-between pr-3 sm:pr-6 lg:pl-6 sticky top-0 z-40 gap-2 sm:gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              className="ml-2 p-2 rounded-lg shrink-0 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] lg:hidden"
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
            <div className="min-w-0 sm:flex sm:items-baseline sm:gap-4">
              <p className="font-cursive text-sm sm:text-lg leading-8 text-[var(--color-brand-navy)] truncate">
                {school?.name ?? 'EduManage'}
              </p>
              {contextLabel && (
                <p className="text-xs sm:text-sm text-[var(--color-text-muted)] truncate">{contextLabel}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <SuperAdminSchoolSelector />

            <Link
              to="/account"
              aria-label={`Mon compte${user ? ` : ${user.first_name} ${user.last_name}` : ''}`}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[var(--color-surface-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            >
              <span className="hidden min-w-0 text-right sm:block">
                <span className="block max-w-36 truncate text-sm font-medium text-[var(--color-text)]">
                  {user ? `${user.first_name} ${user.last_name}` : 'Utilisateur'}
                </span>
                <span className="block text-xs text-[var(--color-text-muted)]">
                  {user ? ROLE_LABELS[user.role] : ''}
                </span>
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-[var(--color-primary-foreground)]">
                {initials}
              </span>
            </Link>
          </div>
        </header>
        <OfflineBanner />

        <main className="school-page relative flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 space-y-4">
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
          <PageOutlet />
        </main>
      </div>

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {MockControlPanel && (
        <Suspense fallback={null}>
          <MockControlPanel />
        </Suspense>
      )}
    </div>
  )
}
