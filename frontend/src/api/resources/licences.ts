import { apiFetch } from '../client'
import type { LicenceDto, LicenceInput } from '../types/licences'

export function getLicences(): Promise<LicenceDto[]> {
  return apiFetch<LicenceDto[]>('/licences/')
}

export function createLicence(payload: LicenceInput): Promise<LicenceDto> {
  return apiFetch<LicenceDto>('/licences/', { method: 'POST', body: payload })
}

export function updateLicence(id: string, payload: LicenceInput): Promise<LicenceDto> {
  return apiFetch<LicenceDto>(`/licences/${id}/`, { method: 'PATCH', body: payload })
}

export function deleteLicence(id: string): Promise<void> {
  return apiFetch<void>(`/licences/${id}/`, { method: 'DELETE' })
}
