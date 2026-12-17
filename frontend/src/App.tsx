import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, ProtectedRoute, useAuth } from './auth'
import { getDefaultHomeRoute } from './config/navigation'
import { AcademicContextProvider } from './features/academics/AcademicContext'
import { ClassroomDetailPage } from './features/academics/ClassroomDetailPage'
import { ClassroomsPage } from './features/academics/ClassroomsPage'
import { MyClassesPage } from './features/academics/MyClassesPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { AppLayout } from './layouts/AppLayout'
import { ParentLayout } from './layouts/ParentLayout'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

const ForgotPasswordPage = lazy(() =>
  import('./features/auth/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
)
const ResetPasswordPage = lazy(() =>
  import('./features/auth/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  })),
)
const SchoolsPage = lazy(() =>
  import('./features/schools/SchoolsPage').then((m) => ({
    default: m.SchoolsPage,
  })),
)
const StudentsPage = lazy(() =>
  import('./features/students/StudentsPage').then((m) => ({
    default: m.StudentsPage,
  })),
)
const StudentDetailPage = lazy(() =>
  import('./features/students/StudentDetailPage').then((m) => ({
    default: m.StudentDetailPage,
  })),
)
const TeachersPage = lazy(() =>
  import('./features/teachers/TeachersPage').then((m) => ({
    default: m.TeachersPage,
  })),
)
const TeacherDetailPage = lazy(() =>
  import('./features/teachers/TeacherDetailPage').then((m) => ({
    default: m.TeacherDetailPage,
  })),
)
const SubjectsPage = lazy(() =>
  import('./features/subjects/SubjectsPage').then((m) => ({
    default: m.SubjectsPage,
  })),
)
const FinanceHubPage = lazy(() =>
  import('./features/payments/FinanceHubPage').then((m) => ({
    default: m.FinanceHubPage,
  })),
)
const GradesHubPage = lazy(() =>
  import('./features/grades/GradesHubPage').then((m) => ({
    default: m.GradesHubPage,
  })),
)
const GradeEntryPage = lazy(() =>
  import('./features/grades/GradeEntryPage').then((m) => ({
    default: m.GradeEntryPage,
  })),
)

function RouteLoadingFallback() {
  return (
    <div className="p-6 text-sm text-[var(--color-text-muted)]" role="status">
      Chargement de la page...
    </div>
  )
}

function RootRedirect() {
  const { status, isAuthenticated, user } = useAuth()
  if (status === 'loading') {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[var(--color-bg)]"
        role="status"
      >
        <p className="text-sm text-[var(--color-text-muted)]">Restauration de la session...</p>
      </div>
    )
  }
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />
  }
  return <Navigate to={getDefaultHomeRoute(user.role)} replace />
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CASHIER']} />
        }
      >
        <Route element={<AppLayout />}>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}>
                <PlaceholderPage
                  title="Tableau de bord"
                  description="Les indicateurs de l'établissement seront affichés ici."
                  sprintLabel="F6"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/schools"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']} feature="tenants">
                <SchoolsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/classrooms"
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN']}
                feature="classrooms"
              >
                <ClassroomsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/classrooms/:id"
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}
                feature="classrooms"
              >
                <ClassroomDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-classes"
            element={
              <ProtectedRoute allowedRoles={['TEACHER']} feature="classrooms">
                <MyClassesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/students"
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}
                feature="students"
              >
                <StudentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/students/:id"
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}
                feature="students"
              >
                <StudentDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teachers"
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}
                feature="teachers"
              >
                <TeachersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teachers/:id"
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}
                feature="teachers"
              >
                <TeacherDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/subjects"
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN']}
                feature="classrooms"
                minLevel="A"
              >
                <SubjectsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grades"
            element={
              <ProtectedRoute feature="grades" minLevel="L">
                <GradesHubPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grades/entry"
            element={
              <ProtectedRoute feature="grades" minLevel="L">
                <GradeEntryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finance"
            element={
              <ProtectedRoute feature="tuition_payments" minLevel="E">
                <FinanceHubPage />
              </ProtectedRoute>
            }
          />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['PARENT']} />}>
        <Route element={<ParentLayout />}>
          <Route
            path="/parent"
            element={
              <PlaceholderPage
                title="Accueil parent"
                description="Synthèse scolaire et pension de vos enfants."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/results"
            element={
              <PlaceholderPage
                title="Résultats"
                description="Notes et bulletins publiés par séquence."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/support"
            element={
              <PlaceholderPage
                title="Assistance"
                description="Messagerie et demandes auprès de l'école."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/notifications"
            element={
              <PlaceholderPage
                title="Notifications"
                description="Alertes scolaires et paiements."
                sprintLabel="F5"
              />
            }
          />
          <Route
            path="/parent/profile"
            element={
              <PlaceholderPage
                title="Profil parent"
                description="Informations personnelles et sécurité."
                sprintLabel="F5"
              />
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}

function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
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
