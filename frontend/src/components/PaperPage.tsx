import type { ReactNode } from 'react'
import logoUrl from '../assets/logo.webp'
import { useAuth } from '../auth/AuthContext'
import { LogoutWarning } from '../layouts/LogoutWarning'
import { useLogout } from '../layouts/useLogout'

/** Page sans menu, sur papier réglé : choix de l'espace ou de l'école après la connexion. */
export function PaperPage({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  const { user } = useAuth()
  const logout = useLogout()
  return (
    <div className="choose-school min-h-screen">
      <div className="mx-auto max-w-5xl px-3 sm:px-10">
        <div className="min-h-screen border-l-2 border-[var(--color-accent)] py-6 pl-4 sm:py-8 sm:pl-10">
          <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 pb-8">
            <img src={logoUrl} alt="EduManage" width={440} height={232} className="h-auto w-32" />
            <div className="flex flex-wrap items-center gap-x-5">
              <span className="text-sm font-medium">
                {user?.first_name} {user?.last_name}
              </span>
              <button
                type="button"
                onClick={() => void logout.request()}
                className="text-action min-h-11 text-sm text-[var(--color-text-muted)]"
              >
                Déconnexion
              </button>
            </div>
          </header>
          <main>
            <h1 className="font-cursive max-w-2xl text-2xl leading-relaxed text-[var(--color-primary)] sm:text-3xl sm:leading-relaxed">
              {title}
            </h1>
            <p className="mt-3 mb-8 text-[var(--color-text-muted)]">{subtitle}</p>
            {children}
          </main>
        </div>
      </div>
      <LogoutWarning logout={logout} />
    </div>
  )
}
