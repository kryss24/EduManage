import { Suspense } from 'react'
import { useLocation, Routes, Route } from 'react-router-dom'
import { ProtectedRoute } from './auth'
import { ReauthDialog } from './auth/ReauthDialog'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { OfflineSync } from './features/offline/OfflineSync'
import { SpaceGate } from './features/spaces/SpaceGate'
import { ChooseSchoolPage } from './features/teacherSchools/ChooseSchoolPage'
import { TeacherSchoolGate } from './features/teacherSchools/TeacherSchoolGate'
import { AppLayout } from './layouts/AppLayout'
import { ParentLayout } from './layouts/ParentLayout'
import {
  LandingPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  DashboardPage,
  SchoolsPage,
  ClassroomsPage,
  ClassroomDetailPage,
  MyClassesPage,
  StudentsPage,
  StudentDetailPage,
  TeachersPage,
  TeacherDetailPage,
  SubjectsPage,
  GradesHubPage,
  GradeEntryPage,
  OfflineGridsPage,
  NoticesPage,
  SupportRequestsPage,
  FinanceHubPage,
  AccountPage,
  SettingsPage,
  ParentHomePage,
  ParentResultsPage,
  ParentSupportPage,
  ParentNotificationsPage,
  ParentProfilePage,
} from './lazyPages'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { UpdatePrompt } from './pwa/UpdatePrompt'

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

          <Route element={<SpaceGate />}>
            <Route path="/choose-post" element={null} />
            <Route
              element={
                <ProtectedRoute
                  allowedRoles={['SUPER_ADMIN', 'SCHOOL_ADMIN', 'TEACHER', 'CASHIER']}
                />
              }
            >
              <Route path="/choose-school" element={<ChooseSchoolPage />} />
              <Route
                element={
                  <TeacherSchoolGate>
                    <AppLayout />
                  </TeacherSchoolGate>
                }
              >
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
                  path="/support-requests"
                  element={
                    <ProtectedRoute feature="communications" minLevel="A">
                      <SupportRequestsPage />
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
