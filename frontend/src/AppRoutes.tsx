import { Routes, Route } from 'react-router-dom'
import { ProtectedRoute } from './auth'
import { ReauthDialog } from './auth/ReauthDialog'
import { PageFrame } from './components/PageFrame'
import { ConsentGate } from './features/consents/ConsentGate'
import { CookieNotice } from './features/legal/CookieNotice'
import { OfflineSync } from './features/offline/OfflineSync'
import { SpaceGate } from './features/spaces/SpaceGate'
import { ChooseSchoolPage } from './features/teacherSchools/ChooseSchoolPage'
import { TeacherSchoolGate } from './features/teacherSchools/TeacherSchoolGate'
import { AppLayout } from './layouts/AppLayout'
import { ParentLayout } from './layouts/ParentLayout'
import {
  LandingPage,
  PrivacyPage,
  CookiesPage,
  TermsPage,
  LegalNoticePage,
  ForgotPasswordPage,
  ResetPasswordPage,
  DashboardPage,
  SchoolsPage,
  ClassroomsPage,
  ClassroomDetailPage,
  MyClassesPage,
  MyLessonsPage,
  MySalariesPage,
  StudentsPage,
  StudentDetailPage,
  StudentCardsPage,
  HonorRollsPage,
  TimetablePage,
  AttendancePage,
  RollCallPage,
  CheckInPage,
  RoomPostersPage,
  TemplateEditorPage,
  TeachersPage,
  TeacherDetailPage,
  SubjectsPage,
  GradesHubPage,
  GradeEntryPage,
  OfflineGridsPage,
  NewYearPage,
  NoticesPage,
  SupportRequestsPage,
  FinanceHubPage,
  TeacherHoursPage,
  AccountPage,
  SettingsPage,
  ParentHomePage,
  ParentResultsPage,
  ParentTimetablePage,
  ParentAttendancePage,
  ParentSupportPage,
  ParentNotificationsPage,
  ParentProfilePage,
  HelpPage,
  GuidePage,
} from './lazyPages'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { AppSignals } from './pwa/AppSignals'

const PARENT_ROUTES = (
  <Route element={<ProtectedRoute allowedRoles={['PARENT']} />}>
    <Route
      element={
        <ConsentGate>
          <ParentLayout />
        </ConsentGate>
      }
    >
      <Route path="/parent" element={<ParentHomePage />} />
      <Route path="/parent/timetable" element={<ParentTimetablePage />} />
      <Route path="/parent/attendance" element={<ParentAttendancePage />} />
      <Route path="/parent/results" element={<ParentResultsPage />} />
      <Route path="/parent/support" element={<ParentSupportPage />} />
      <Route path="/parent/notifications" element={<ParentNotificationsPage />} />
      <Route path="/parent/profile" element={<ParentProfilePage />} />
      <Route path="/parent/help" element={<HelpPage />} />
      <Route path="/parent/help/:slug" element={<GuidePage />} />
    </Route>
  </Route>
)

const TEACHER_ROUTES = (
  [
    ['/my-classes', MyClassesPage, 'classrooms'],
    ['/my-lessons', MyLessonsPage, undefined],
    ['/check-in', CheckInPage, 'attendance'],
    ['/my-salaries', MySalariesPage, undefined],
  ] as const
).map(([path, Page, feature]) => (
  <Route
    key={path}
    path={path}
    element={
      <ProtectedRoute allowedRoles={['TEACHER']} feature={feature}>
        <Page />
      </ProtectedRoute>
    }
  />
))

const FEATURE_ROUTES = (
  [
    ['/timetable', 'classrooms', 'A', TimetablePage],
    ['/attendance', 'attendance', 'A', AttendancePage],
    ['/roll-call', 'attendance', 'E', RollCallPage],
    ['/support-requests', 'communications', 'A', SupportRequestsPage],
    ['/students/cards', 'students', 'A', StudentCardsPage],
    ['/grades/honor-rolls', 'grades', 'A', HonorRollsPage],
    ['/grades/offline', 'grades', 'E', OfflineGridsPage],
    ['/notices', 'communications', 'E', NoticesPage],
    ['/finance/hours/:id', 'teacher_salaries', 'L', TeacherHoursPage],
    ['/settings/new-year/:id', 'classrooms', 'A', NewYearPage],
    ['/settings/room-qr', 'attendance', 'A', RoomPostersPage],
    ['/settings/templates/:id', 'school_settings', 'A', TemplateEditorPage],
  ] as const
).map(([path, feature, minLevel, Page]) => (
  <Route
    key={path}
    path={path}
    element={
      <ProtectedRoute feature={feature} minLevel={minLevel}>
        <Page />
      </ProtectedRoute>
    }
  />
))

export function AppRoutes() {
  return (
    <>
      <PageFrame>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/confidentialite" element={<PrivacyPage />} />
          <Route path="/cookies" element={<CookiesPage />} />
          <Route path="/conditions-utilisation" element={<TermsPage />} />
          <Route path="/mentions-legales" element={<LegalNoticePage />} />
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
                {TEACHER_ROUTES}
                {FEATURE_ROUTES}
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
                <Route path="/help" element={<HelpPage />} />
                <Route path="/help/:slug" element={<GuidePage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            {PARENT_ROUTES}
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </PageFrame>
      <CookieNotice />
      <ReauthDialog />
      <OfflineSync />
      <AppSignals />
    </>
  )
}
