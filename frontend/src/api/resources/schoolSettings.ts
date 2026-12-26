import { apiFetch } from '../client'
import type { SchoolSettingsDto, SchoolSettingsInput } from '../types/schoolSettings'

export function getSchoolSettings(schoolId?: string): Promise<SchoolSettingsDto> {
  return apiFetch<SchoolSettingsDto>('/school-settings/', { schoolId })
}

export function updateSchoolSettings(payload: SchoolSettingsInput): Promise<SchoolSettingsDto> {
  return apiFetch<SchoolSettingsDto>('/school-settings/', { method: 'PATCH', body: payload })
}
