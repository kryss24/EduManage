import { apiFetch } from '../client'
import type { AlertDeviceDto, AlertDeviceInput, AlertsDto } from '../types/alerts'

const BASE = '/parent/alerts/'

export const getAlerts = () => apiFetch<AlertsDto>(BASE)

export const addAlertDevice = (body: AlertDeviceInput) =>
  apiFetch<AlertDeviceDto>(`${BASE}devices/`, { method: 'POST', body })

export const setAlertDiscreet = ({ id, discreet }: { id: string; discreet: boolean }) =>
  apiFetch<AlertDeviceDto>(`${BASE}devices/${id}/`, { method: 'PATCH', body: { discreet } })

export const removeAlertDevice = (id: string) =>
  apiFetch<void>(`${BASE}devices/${id}/`, { method: 'DELETE' })

export const testAlertDevice = (id: string) =>
  apiFetch<{ ok: boolean }>(`${BASE}devices/${id}/test/`, { method: 'POST' })
