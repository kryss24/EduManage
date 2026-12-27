import { useAuth } from '../../auth'
import { AdminDashboard } from './AdminDashboard'
import { PlatformDashboard } from './PlatformDashboard'
import { TeacherDashboard } from './TeacherDashboard'

export function DashboardPage() {
  const { user, effectiveSchoolId } = useAuth()
  if (user?.role === 'SUPER_ADMIN' && !effectiveSchoolId) return <PlatformDashboard />
  return user?.role === 'TEACHER' ? <TeacherDashboard /> : <AdminDashboard />
}
