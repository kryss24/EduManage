import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext, type AuthContextValue } from './auth/AuthContext'
import { NOT_FOUND_PAGE, PUBLIC_PAGES, SITE_URL } from './config/pages'
import { CookiesPage } from './features/legal/CookiesPage'
import { LegalNoticePage } from './features/legal/LegalNoticePage'
import { PrivacyPage } from './features/legal/PrivacyPage'
import { TermsPage } from './features/legal/TermsPage'
import { LandingPage } from './pages/LandingPage'

/** Contenu enregistré dans le HTML : lisible sans JavaScript et affiché sans attendre. */
const CONTENTS: Record<string, ReactNode> = {
  '/': <LandingPage />,
  '/confidentialite': <PrivacyPage />,
  '/cookies': <CookiesPage />,
  '/conditions-utilisation': <TermsPage />,
  '/mentions-legales': <LegalNoticePage />,
}

const queryClient = new QueryClient()

const VISITOR = { isAuthenticated: false, user: null } as AuthContextValue

/** Utilisé par `scripts/prerender.mjs`, jamais par le navigateur. */
export const site = {
  url: SITE_URL,
  pages: [...PUBLIC_PAGES, NOT_FOUND_PAGE].map((page) => ({
    ...page,
    html: CONTENTS[page.path]
      ? renderToStaticMarkup(
          <MemoryRouter initialEntries={[page.path]}>
            <QueryClientProvider client={queryClient}>
              <AuthContext.Provider value={VISITOR}>{CONTENTS[page.path]}</AuthContext.Provider>
            </QueryClientProvider>
          </MemoryRouter>,
        )
      : '',
  })),
}
