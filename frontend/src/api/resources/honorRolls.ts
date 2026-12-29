import { apiDownload, apiFetch } from '../client'
import type {
  HonorRollDto,
  HonorRollSettingsDto,
  HonorRollSettingsInput,
  HonorRollTarget,
} from '../types/honorRolls'

const BASE = '/honor-rolls/'

const post = (action: string, body: object) =>
  apiFetch<HonorRollDto>(`${BASE}${action}/`, { method: 'POST', body })

/** Sans période : la dernière qui est complète. */
export function getHonorRoll(classroom: string, period?: string): Promise<HonorRollDto> {
  const params = new URLSearchParams({ classroom, ...(period && { period }) })
  return apiFetch<HonorRollDto>(`${BASE}?${params}`)
}

/** Crée la liste, ou lui applique les réglages du moment. */
export const applyHonorRoll = (target: HonorRollTarget) => post('apply', target)

export const removeFromHonorRoll = (
  input: HonorRollTarget & { student: string; reason: string },
) => post('remove', input)

export const restoreToHonorRoll = (input: HonorRollTarget & { student: string }) =>
  post('restore', input)

export function printHonorRolls(
  input: HonorRollTarget & { students?: string[] },
): Promise<{ blob: Blob; filename: string }> {
  return apiDownload(`${BASE}print/`, { method: 'POST', body: input })
}

export function getHonorRollSettings(): Promise<HonorRollSettingsDto> {
  return apiFetch<HonorRollSettingsDto>(`${BASE}settings/`)
}

export function updateHonorRollSettings(
  input: HonorRollSettingsInput,
): Promise<HonorRollSettingsDto> {
  return apiFetch<HonorRollSettingsDto>(`${BASE}settings/`, { method: 'PATCH', body: input })
}
