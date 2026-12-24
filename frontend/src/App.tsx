import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './auth'
import { AcademicContextProvider } from './features/academics/AcademicContext'
import { AppRoutes } from './AppRoutes'

function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
      // Hors connexion, un enregistrement échoue tout de suite au lieu de partir plus tard à l'insu
      // de l'utilisateur
      mutations: { networkMode: 'always' },
    },
  })
}

export function App() {
  const [queryClient] = useState(createAppQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AcademicContextProvider>
            <AppRoutes />
          </AcademicContextProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App

export { AppRoutes } from './AppRoutes'
