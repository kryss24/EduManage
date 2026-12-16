import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../App'
import { AuthProvider } from '../auth'
import { AcademicContextProvider } from '../features/academics/AcademicContext'
import { mockDb } from '../mocks/db'

export function renderApp(initialEntries: string[] = ['/login']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
    },
  })

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>
          <AcademicContextProvider>
            <AppRoutes />
          </AcademicContextProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return { ...utils, queryClient }
}

export function seedMockSessionCookie(email: string) {
  const user = mockDb.users.find((u) => u.email === email)
  if (!user) {
    throw new Error(`Mock user not found: ${email}`)
  }
  const token = `mock-refresh-test-${user.id}`
  mockDb.activeRefreshUserByToken.set(token, user.id)
  document.cookie = `edumanage_mock_refresh=${encodeURIComponent(token)}; Path=/; SameSite=Lax`
}
