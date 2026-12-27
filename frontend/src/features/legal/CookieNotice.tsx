import { useState } from 'react'
import { Link, matchPath, useLocation } from 'react-router-dom'
import { Button } from '../../components/ui'
import { PUBLIC_PAGES } from '../../config/pages'

const COOKIE = 'edumanage_cookies_lu=1'
const SIX_MONTHS = 180 * 24 * 60 * 60

const wasRead = () => document.cookie.split('; ').includes(COOKIE)

function remember() {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${COOKIE}; Max-Age=${SIX_MONTHS}; Path=/; SameSite=Lax${secure}`
}

/**
 * Information seulement : le seul cookie est indispensable, il n'y a rien à refuser. Il reste
 * dans la page, après son contenu, pour ne jamais en cacher la fin.
 */
export function CookieNotice() {
  const { pathname } = useLocation()
  const [isRead, setIsRead] = useState(wasRead)
  if (isRead || !PUBLIC_PAGES.some(({ path }) => matchPath(path, pathname))) return null

  return (
    <aside
      aria-label="Cookies"
      className="no-print pointer-events-none sticky bottom-0 z-40 mx-auto max-w-7xl p-3 sm:px-6"
    >
      <div className="ruled-sheet pointer-events-auto max-w-md rounded-xl border border-[#c3cddd] p-4 text-sm shadow-lg">
        <div className="ruled-margin pl-3">
          <p className="font-semibold text-[var(--color-brand-navy)]">
            Un seul cookie, pour rester connecté
          </p>
          <p className="mt-1 text-[#4b5563]">
            EduManage utilise un cookie indispensable à votre connexion. Aucune publicité, aucune
            mesure d’audience, aucun partage.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              onClick={() => {
                remember()
                setIsRead(true)
              }}
            >
              J’ai compris
            </Button>
            <Link
              to="/cookies"
              className="py-2 font-medium text-[var(--color-primary)] hover:underline"
            >
              En savoir plus
            </Link>
          </div>
        </div>
      </div>
    </aside>
  )
}
