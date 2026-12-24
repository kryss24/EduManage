import { useAuth } from '../../auth'
import { AdminDashboard } from './AdminDashboard'
import { TeacherDashboard } from './TeacherDashboard'

export function DashboardPage() {
  const { user } = useAuth()
  return user?.role === 'TEACHER' ? <TeacherDashboard /> : <AdminDashboard />
}
