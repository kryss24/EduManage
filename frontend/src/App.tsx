import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, ProtectedRoute } from './auth'
import { ReauthDialog } from './auth/ReauthDialog'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { OfflineSync } from './features/offline/OfflineSync'
import { UpdatePrompt } from './pwa/UpdatePrompt'
import { AcademicContextProvider } from './features/academics/AcademicContext'
import { AppLayout } from './layouts/AppLayout'
import { ParentLayout } from './layouts/ParentLayout'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'

const ClassroomDetailPage = lazy(() =>
  import('./features/academics/ClassroomDetailPage').then((m) => ({
    default: m.ClassroomDetailPage,
  })),
)
const ClassroomsPage = lazy(() =>
  import('./features/academics/ClassroomsPage').then((m) => ({
    default: m.ClassroomsPage,
  })),
)
const MyClassesPage = lazy(() =>
  import('./features/academics/MyClassesPage').then((m) => ({
    default: m.MyClassesPage,
  })),
)
const AccountPage = lazy(() =>
  import('./features/settings/AccountPage').then((m) => ({
    default: m.AccountPage,
  })),
)
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
)
const DashboardPage = lazy(() =>
  import('./features/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
)
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({
    default: m.LandingPage,
  })),
)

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
const NoticesPage = lazy(() =>
  import('./features/notices/NoticesPage').then((m) => ({
    default: m.NoticesPage,
  })),
)
const ParentHomePage = lazy(() =>
  import('./features/parent/ParentHomePage').then((m) => ({
    default: m.ParentHomePage,
  })),
)
const ParentResultsPage = lazy(() =>
  import('./features/parent/ParentResultsPage').then((m) => ({
    default: m.ParentResultsPage,
  })),
)
const ParentSupportPage = lazy(() =>
  import('./features/parent/ParentSupportPage').then((m) => ({
    default: m.ParentSupportPage,
  })),
)
const ParentNotificationsPage = lazy(() =>
  import('./features/parent/ParentNotificationsPage').then((m) => ({
    default: m.ParentNotificationsPage,
  })),
)
const ParentProfilePage = lazy(() =>
  import('./features/parent/ParentProfilePage').then((m) => ({
    default: m.ParentProfilePage,
  })),
)

const OfflineGridsPage = lazy(() =>
  import('./features/offline/OfflineGridsPage').then((m) => ({
    default: m.OfflineGridsPage,
  })),
)

function RouteLoadingFallback() {
  return (
    <div className="p-6 text-sm text-[var(--color-text-muted)]" role="status">
      Chargement de la page...
    </div>
  )
}

export function AppRoutes() {
  const { pathname } = useLocation()
  return (
    <RouteErrorBoundary resetKey={pathname}>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            element={
              <ProtectedRoute
                allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CASHIER']}
              />
            }
          >
            <Route element={<AppLayout />}>
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER']}>
                    <DashboardPage />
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
                path="/grades/offline"
                element={
                  <ProtectedRoute feature="grades" minLevel="E">
                    <OfflineGridsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notices"
                element={
                  <ProtectedRoute feature="communications" minLevel="E">
                    <NoticesPage />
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
              <Route path="/account" element={<AccountPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['PARENT']} />}>
            <Route element={<ParentLayout />}>
              <Route path="/parent" element={<ParentHomePage />} />
              <Route path="/parent/results" element={<ParentResultsPage />} />
              <Route path="/parent/support" element={<ParentSupportPage />} />
              <Route path="/parent/notifications" element={<ParentNotificationsPage />} />
              <Route path="/parent/profile" element={<ParentProfilePage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      <ReauthDialog />
      <OfflineSync />
      <UpdatePrompt />
    </RouteErrorBoundary>
  )
}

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
