import { apiFetch } from '../client'
import type {
  SchoolImageKind,
  SchoolImagesDto,
  SchoolSettingsDto,
  SchoolSettingsInput,
} from '../types/schoolSettings'

export function getSchoolSettings(schoolId?: string): Promise<SchoolSettingsDto> {
  return apiFetch<SchoolSettingsDto>('/school-settings/', { schoolId })
}

export function updateSchoolSettings(payload: SchoolSettingsInput): Promise<SchoolSettingsDto> {
  return apiFetch<SchoolSettingsDto>('/school-settings/', { method: 'PATCH', body: payload })
}

export function getSchoolImages(): Promise<SchoolImagesDto> {
  return apiFetch<SchoolImagesDto>('/school-settings/images/')
}

export function uploadSchoolImage(kind: SchoolImageKind, file: File): Promise<SchoolImagesDto> {
  const body = new FormData()
  body.append('image', file)
  return apiFetch<SchoolImagesDto>(`/school-settings/images/${kind}/`, { method: 'POST', body })
}

export function deleteSchoolImage(kind: SchoolImageKind): Promise<void> {
  return apiFetch<void>(`/school-settings/images/${kind}/`, { method: 'DELETE' })
}
