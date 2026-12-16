import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { PARENT_TABS } from '../config/navigation'
import { BrandLogo } from '../components/BrandLogo'
import { NavIcon } from '../components/NavIcon'

export function ParentLayout() {
  const { school, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col max-w-md mx-auto border-x border-[var(--color-border)]">
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-border)] h-14 px-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <BrandLogo compact />
          {school && (
            <span className="text-xs font-medium text-[var(--color-primary-hover)] truncate border-l border-[var(--color-border)] pl-2">
              {school.name}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-danger)] px-2 py-1 rounded"
        >
          Déconnexion
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-4 pb-20">
        <Outlet />
      </main>

      <nav
        aria-label="Navigation parent"
        className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[var(--color-surface)] border-t border-[var(--color-border)] h-16 grid grid-cols-5 z-30"
      >
        {PARENT_TABS.map((tab) => (
          <NavLink
            key={tab.id}
            to={tab.to}
            end={tab.to === '/parent'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-[var(--color-primary)]'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`
            }
          >
            <NavIcon name={tab.icon} className="w-5 h-5" />
            <span className="truncate max-w-full px-1">{tab.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
