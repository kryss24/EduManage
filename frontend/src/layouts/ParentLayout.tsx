import { useState } from 'react'
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth'
import monogramUrl from '../assets/monogram.webp'
import { OfflineBanner } from '../components/OfflineBanner'
import { PageOutlet } from '../components/PageOutlet'
import { NavIcon } from '../components/NavIcon'
import { PARENT_TABS } from '../config/navigation'
import { useNotificationPolling, useParentNotificationsQuery } from '../features/parent/hooks'
import { shortSchoolName, useParentSchools } from '../features/parent/schools'
import { useActiveChild } from '../features/parent/useActiveChild'
import { SpaceTabs } from '../features/spaces/SpaceTabs'
import { LogoutWarning } from './LogoutWarning'
import { useLogout } from './useLogout'

export function ParentLayout() {
  const { school } = useAuth()
  const logout = useLogout()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const child = searchParams.get('child')
  const childSearch = child ? `?child=${encodeURIComponent(child)}` : ''
  const { hasSeveral } = useParentSchools()
  const { activeChild } = useActiveChild()
  // Sur la page d'un enfant, son école ; ailleurs, toutes à la fois
  const showsChild = pathname === '/parent' || pathname === '/parent/results'
  const schoolTitle = !hasSeveral
    ? school?.name
    : showsChild
      ? activeChild?.school_name
      : 'Mes écoles'
  useNotificationPolling()
  const notificationsQuery = useParentNotificationsQuery()
  const [dismissedBannerId, setDismissedBannerId] = useState<string | null>(null)

  const unreadCount = notificationsQuery.data?.unread_count ?? 0
  const latestUnread = notificationsQuery.data?.results.find((n) => !n.is_read) ?? null
  // L'accueil et la page Notifications affichent déjà les mots non lus
  const alreadyShown = pathname === '/parent' || pathname === '/parent/notifications'
  const showBanner = Boolean(latestUnread && !alreadyShown && dismissedBannerId !== latestUnread.id)

  return (
    <div className="min-h-screen w-full bg-[var(--color-bg)] flex flex-col max-w-md mx-auto border-x border-[var(--color-border)] overflow-x-clip">
      <header className="sticky top-0 z-30 bg-[var(--color-bg)]">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={monogramUrl}
              alt="EduManage"
              width={192}
              height={107}
              className="h-auto w-11 shrink-0"
            />
            {schoolTitle && (
              <span className="font-cursive truncate text-sm leading-8 text-[var(--color-brand-navy)]">
                {schoolTitle}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void logout.request()}
            className="shrink-0 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-danger)] px-2 py-1 rounded"
          >
            Déconnexion
          </button>
        </div>
        <SpaceTabs className="mx-4" />
        <div aria-hidden="true" className="notepad-rings" />
      </header>
      <LogoutWarning logout={logout} />
      <OfflineBanner />

      {showBanner && latestUnread && (
        <div
          role="status"
          className="bg-[var(--color-primary-light)] border-b border-[var(--color-primary)]/30 px-3 py-2 flex items-center justify-between gap-2 text-xs text-[var(--color-primary-hover)]"
        >
          <Link
            to={`/parent/notifications${childSearch}`}
            className="min-w-0 flex-1 font-medium truncate hover:underline"
          >
            {hasSeveral && `${shortSchoolName(latestUnread.school_name)} · `}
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

      <main className="flex-1 min-w-0 pt-3 pb-20">
        <PageOutlet />
      </main>

      <nav
        aria-label="Navigation parent"
        className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[var(--color-surface)] border-t border-[var(--color-border)] h-16 grid grid-cols-5 z-30"
      >
        {PARENT_TABS.map((tab) => {
          const isNotif = tab.id === 'parent-notifications'
          // L'aide s'ouvre depuis le profil
          const holdsHelp = tab.id === 'parent-profile' && pathname.startsWith('/parent/help')
          const notifLabel =
            isNotif && unreadCount > 0
              ? `${tab.label} (${unreadCount} non lue${unreadCount > 1 ? 's' : ''})`
              : tab.label

          return (
            <NavLink
              key={tab.id}
              to={`${tab.to}${childSearch}`}
              end={tab.to === '/parent'}
              aria-label={notifLabel}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)] ${
                  isActive || holdsHelp
                    ? 'font-bold text-[var(--color-brand-navy)]'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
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
                  <span className={isActive || holdsHelp ? 'highlighter' : ''}>{tab.label}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
