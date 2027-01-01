import { lazy } from 'react'

export const ClassroomDetailPage = lazy(() =>
  import('./features/academics/ClassroomDetailPage').then((m) => ({
    default: m.ClassroomDetailPage,
  })),
)

export const ClassroomsPage = lazy(() =>
  import('./features/academics/ClassroomsPage').then((m) => ({
    default: m.ClassroomsPage,
  })),
)

export const TimetablePage = lazy(() =>
  import('./features/timetable/TimetablePage').then((m) => ({
    default: m.TimetablePage,
  })),
)

export const AttendancePage = lazy(() =>
  import('./features/attendance/AttendancePage').then((m) => ({
    default: m.AttendancePage,
  })),
)

export const RollCallPage = lazy(() =>
  import('./features/attendance/RollCallPage').then((m) => ({
    default: m.RollCallPage,
  })),
)

export const ParentAttendancePage = lazy(() =>
  import('./features/parent/ParentAttendancePage').then((m) => ({
    default: m.ParentAttendancePage,
  })),
)

export const MyLessonsPage = lazy(() =>
  import('./features/timetable/MyLessonsPage').then((m) => ({
    default: m.MyLessonsPage,
  })),
)

export const ParentTimetablePage = lazy(() =>
  import('./features/parent/ParentTimetablePage').then((m) => ({
    default: m.ParentTimetablePage,
  })),
)

export const MyClassesPage = lazy(() =>
  import('./features/academics/MyClassesPage').then((m) => ({
    default: m.MyClassesPage,
  })),
)

export const MySalariesPage = lazy(() =>
  import('./features/salaries/MySalariesPage').then((m) => ({
    default: m.MySalariesPage,
  })),
)

export const AccountPage = lazy(() =>
  import('./features/settings/AccountPage').then((m) => ({
    default: m.AccountPage,
  })),
)

export const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
)

export const DashboardPage = lazy(() =>
  import('./features/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
)

export const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({
    default: m.LandingPage,
  })),
)

export const PrivacyPage = lazy(() =>
  import('./features/legal/PrivacyPage').then((m) => ({
    default: m.PrivacyPage,
  })),
)

export const CookiesPage = lazy(() =>
  import('./features/legal/CookiesPage').then((m) => ({
    default: m.CookiesPage,
  })),
)

export const TermsPage = lazy(() =>
  import('./features/legal/TermsPage').then((m) => ({
    default: m.TermsPage,
  })),
)

export const LegalNoticePage = lazy(() =>
  import('./features/legal/LegalNoticePage').then((m) => ({
    default: m.LegalNoticePage,
  })),
)

export const ForgotPasswordPage = lazy(() =>
  import('./features/auth/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
)

export const ResetPasswordPage = lazy(() =>
  import('./features/auth/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  })),
)

export const SchoolsPage = lazy(() =>
  import('./features/schools/SchoolsPage').then((m) => ({
    default: m.SchoolsPage,
  })),
)

export const StudentsPage = lazy(() =>
  import('./features/students/StudentsPage').then((m) => ({
    default: m.StudentsPage,
  })),
)

export const StudentDetailPage = lazy(() =>
  import('./features/students/StudentDetailPage').then((m) => ({
    default: m.StudentDetailPage,
  })),
)

export const HonorRollsPage = lazy(() =>
  import('./features/honorRolls/HonorRollsPage').then((m) => ({
    default: m.HonorRollsPage,
  })),
)

export const StudentCardsPage = lazy(() =>
  import('./features/studentCards/StudentCardsPage').then((m) => ({
    default: m.StudentCardsPage,
  })),
)

export const TemplateEditorPage = lazy(() =>
  import('./features/templates/TemplateEditorPage').then((m) => ({
    default: m.TemplateEditorPage,
  })),
)

export const TeachersPage = lazy(() =>
  import('./features/teachers/TeachersPage').then((m) => ({
    default: m.TeachersPage,
  })),
)

export const TeacherDetailPage = lazy(() =>
  import('./features/teachers/TeacherDetailPage').then((m) => ({
    default: m.TeacherDetailPage,
  })),
)

export const SubjectsPage = lazy(() =>
  import('./features/subjects/SubjectsPage').then((m) => ({
    default: m.SubjectsPage,
  })),
)

export const FinanceHubPage = lazy(() =>
  import('./features/payments/FinanceHubPage').then((m) => ({
    default: m.FinanceHubPage,
  })),
)

export const TeacherHoursPage = lazy(() =>
  import('./features/payroll/TeacherHoursPage').then((m) => ({
    default: m.TeacherHoursPage,
  })),
)

export const GradesHubPage = lazy(() =>
  import('./features/grades/GradesHubPage').then((m) => ({
    default: m.GradesHubPage,
  })),
)

export const GradeEntryPage = lazy(() =>
  import('./features/grades/GradeEntryPage').then((m) => ({
    default: m.GradeEntryPage,
  })),
)

export const NoticesPage = lazy(() =>
  import('./features/notices/NoticesPage').then((m) => ({
    default: m.NoticesPage,
  })),
)

export const SupportRequestsPage = lazy(() =>
  import('./features/support/SupportRequestsPage').then((m) => ({
    default: m.SupportRequestsPage,
  })),
)

export const ParentHomePage = lazy(() =>
  import('./features/parent/ParentHomePage').then((m) => ({
    default: m.ParentHomePage,
  })),
)

export const ParentResultsPage = lazy(() =>
  import('./features/parent/ParentResultsPage').then((m) => ({
    default: m.ParentResultsPage,
  })),
)

export const ParentSupportPage = lazy(() =>
  import('./features/parent/ParentSupportPage').then((m) => ({
    default: m.ParentSupportPage,
  })),
)

export const ParentNotificationsPage = lazy(() =>
  import('./features/parent/ParentNotificationsPage').then((m) => ({
    default: m.ParentNotificationsPage,
  })),
)

export const ParentProfilePage = lazy(() =>
  import('./features/parent/ParentProfilePage').then((m) => ({
    default: m.ParentProfilePage,
  })),
)

export const OfflineGridsPage = lazy(() =>
  import('./features/offline/OfflineGridsPage').then((m) => ({
    default: m.OfflineGridsPage,
  })),
)

export const CheckInPage = lazy(() =>
  import('./features/checkins/CheckInPage').then((m) => ({
    default: m.CheckInPage,
  })),
)

export const RoomPostersPage = lazy(() =>
  import('./features/checkins/RoomPostersPage').then((m) => ({
    default: m.RoomPostersPage,
  })),
)

export const NewYearPage = lazy(() =>
  import('./features/newYear/NewYearPage').then((m) => ({ default: m.NewYearPage })),
)

export const HelpPage = lazy(() =>
  import('./features/help/HelpPage').then((m) => ({ default: m.HelpPage })),
)

export const GuidePage = lazy(() =>
  import('./features/help/GuidePage').then((m) => ({ default: m.GuidePage })),
)
