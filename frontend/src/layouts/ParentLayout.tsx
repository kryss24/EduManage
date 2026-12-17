import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { BrandLogo } from '../components/BrandLogo'
import { NavIcon } from '../components/NavIcon'
import { PARENT_TABS } from '../config/navigation'
import { useParentNotificationsQuery } from '../features/parent/hooks'

export function ParentLayout() {
  const { school, logout } = useAuth()
  const navigate = useNavigate()
  const notificationsQuery = useParentNotificationsQuery()
  const [dismissedBannerId, setDismissedBannerId] = useState<string | null>(null)

  const unreadCount = notificationsQuery.data?.unread_count ?? 0
  const latestUnread = notificationsQuery.data?.results.find((n) => !n.is_read) ?? null
  const showBanner = Boolean(latestUnread && dismissedBannerId !== latestUnread.id)

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen w-full bg-[var(--color-bg)] flex flex-col max-w-md mx-auto border-x border-[var(--color-border)] overflow-x-hidden">
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-border)] h-14 px-4 flex items-center justify-between sticky top-0 z-30 gap-2">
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
          className="shrink-0 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-danger)] px-2 py-1 rounded"
        >
          Déconnexion
        </button>
      </header>

      {showBanner && latestUnread && (
        <div
          role="status"
          className="bg-[var(--color-primary-light)] border-b border-[var(--color-primary)]/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-[var(--color-primary-hover)]"
        >
          <Link to="/parent/notifications" className="min-w-0 flex-1 font-medium truncate hover:underline">
            {latestUnread.title} : {latestUnread.message}
          </Link>
          <button
            type="button"
            aria-label="Fermer le bandeau de notification"
            onClick={() => setDismissedBannerId(latestUnread.id)}
            className="shrink-0 px-1.5 py-0.5 rounded hover:bg-black/5 font-bold"
          >
            ×
          </button>
        </div>
      )}

      <main className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-4 pb-20">
        <Outlet />
      </main>

      <nav
        aria-label="Navigation parent"
        className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[var(--color-surface)] border-t border-[var(--color-border)] h-16 grid grid-cols-5 z-30"
      >
        {PARENT_TABS.map((tab) => {
          const isNotif = tab.id === 'parent-notifications'
          const notifLabel =
            isNotif && unreadCount > 0
              ? `${tab.label} (${unreadCount} non lue${unreadCount > 1 ? 's' : ''})`
              : tab.label

          return (
            <NavLink
              key={tab.id}
              to={tab.to}
              end={tab.to === '/parent'}
              aria-label={notifLabel}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)] ${
                  isActive
                    ? 'text-[var(--color-primary)]'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`
              }
            >
              <span className="relative inline-flex">
                <NavIcon name={tab.icon} className="w-5 h-5" />
                {isNotif && unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-[var(--color-danger)] text-white text-[10px] font-bold flex items-center justify-center leading-none"
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
