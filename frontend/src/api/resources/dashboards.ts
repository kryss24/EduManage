import { apiFetch } from '../client'
import { buildQueryString } from '../pagination'
import type { AdminDashboardDto, TeacherDashboardDto } from '../types/dashboards'
import type { PlatformDashboardDto } from '../types/platform'

export function getPlatformDashboard(): Promise<PlatformDashboardDto> {
  return apiFetch<PlatformDashboardDto>('/dashboards/platform/')
}

export function getAdminDashboard(academicYearId?: string): Promise<AdminDashboardDto> {
  return apiFetch<AdminDashboardDto>(
    `/dashboards/admin/${buildQueryString({ academic_year: academicYearId })}`,
  )
}

export function getTeacherDashboard(): Promise<TeacherDashboardDto> {
  return apiFetch<TeacherDashboardDto>('/dashboards/teacher/')
}
